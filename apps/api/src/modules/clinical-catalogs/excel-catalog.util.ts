import { createHash } from 'node:crypto';
import ExcelJS from 'exceljs';

export interface ParsedCie10Row {
  code: string;
  description: string;
  chapter: string | null;
  parentCode: string | null;
  catalogVersion: string | null;
  isSelectable: boolean;
}

export interface ParsedMedicationRow {
  code: string;
  genericName: string;
  commercialName: string | null;
  presentation: string | null;
  concentration: string;
  pharmaceuticalForm: string;
  administrationRoute: string;
  isControlled: boolean;
  unitPricePen: string | null;
}

export interface CatalogImportRowError {
  rowNumber: number;
  message: string;
}

function normalizeHeader(raw: string): string {
  return raw
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '');
}

function cellToString(value: ExcelJS.CellValue): string {
  if (value === null || value === undefined) return '';
  if (typeof value === 'string') return value.trim();
  if (typeof value === 'number' || typeof value === 'boolean') return String(value).trim();
  if (value instanceof Date) return value.toISOString();
  if (typeof value === 'object') {
    if ('richText' in value && Array.isArray(value.richText)) {
      return value.richText
        .map((part) => part.text)
        .join('')
        .trim();
    }
    if ('result' in value && value.result !== undefined && value.result !== null) {
      return String(value.result).trim();
    }
    if ('text' in value && typeof value.text === 'string') {
      return value.text.trim();
    }
  }
  return String(value).trim();
}

function parseBooleanCell(raw: string, defaultValue: boolean): boolean {
  const norm = raw.trim().toUpperCase();
  if (!norm) return defaultValue;
  if (['1', 'SI', 'SÍ', 'TRUE', 'YES', 'S', 'X'].includes(norm)) return true;
  if (['0', 'NO', 'FALSE', 'N'].includes(norm)) return false;
  return defaultValue;
}

function parseCsvLines(text: string): string[][] {
  const cleaned = text.replace(/^\uFEFF/, '');
  const lines = cleaned.split(/\r?\n/).filter((line) => line.trim().length > 0);
  if (lines.length === 0) return [];
  const firstLine = lines[0] ?? '';
  const delimiter = firstLine.split(';').length > firstLine.split(',').length ? ';' : ',';

  return lines.map((line) => {
    const cells: string[] = [];
    let current = '';
    let inQuotes = false;
    for (let i = 0; i < line.length; i += 1) {
      const ch = line[i]!;
      if (ch === '"') {
        if (inQuotes && line[i + 1] === '"') {
          current += '"';
          i += 1;
        } else {
          inQuotes = !inQuotes;
        }
      } else if (ch === delimiter && !inQuotes) {
        cells.push(current.trim());
        current = '';
      } else {
        current += ch;
      }
    }
    cells.push(current.trim());
    return cells;
  });
}

function pickColumn(rowMap: Record<string, string>, aliases: string[]): string {
  for (const alias of aliases) {
    const val = rowMap[alias];
    if (val !== undefined && val.length > 0) {
      return val;
    }
  }
  return '';
}

function parseHtmlTableRows(
  htmlText: string,
): Array<{ rowNumber: number; map: Record<string, string> }> {
  const trMatches = htmlText.match(/<tr\b[^>]*>[\s\S]*?<\/tr>/gi);
  if (!trMatches || trMatches.length < 2) return [];

  const extractCells = (trHtml: string): string[] => {
    const cells: string[] = [];
    const cellRegex = /<t[dh]\b[^>]*>([\s\S]*?)<\/t[dh]>/gi;
    let m: RegExpExecArray | null;
    while ((m = cellRegex.exec(trHtml)) !== null) {
      const stripped = m[1]!
        .replace(/<[^>]+>/g, ' ')
        .replace(/&nbsp;/gi, ' ')
        .replace(/&amp;/gi, '&')
        .replace(/&lt;/gi, '<')
        .replace(/&gt;/gi, '>')
        .replace(/&quot;/gi, '"')
        .replace(/\s+/g, ' ')
        .trim();
      cells.push(stripped);
    }
    return cells;
  };

  const headers = extractCells(trMatches[0]!).map(normalizeHeader);
  const rows: Array<{ rowNumber: number; map: Record<string, string> }> = [];
  for (let i = 1; i < trMatches.length; i += 1) {
    const cells = extractCells(trMatches[i]!);
    const map: Record<string, string> = {};
    let hasAny = false;
    headers.forEach((h, idx) => {
      const val = (cells[idx] ?? '').trim();
      if (val) hasAny = true;
      if (h) map[h] = val;
    });
    if (hasAny) {
      rows.push({ rowNumber: i + 1, map });
    }
  }
  return rows;
}

async function readWorksheetRows(
  buffer: Buffer,
): Promise<Array<{ rowNumber: number; map: Record<string, string> }>> {
  // Detectar exportación HTML-table (.xls de Súper Oso / promedicon.cash)
  const headText = buffer.subarray(0, 512).toString('utf8').toLowerCase();
  if (headText.includes('<table') || headText.includes('<tr') || headText.includes('<meta')) {
    return parseHtmlTableRows(buffer.toString('utf8'));
  }

  const workbook = new ExcelJS.Workbook();
  await workbook.xlsx.load(buffer as unknown as Parameters<ExcelJS.Xlsx['load']>[0]);
  const sheet = workbook.worksheets[0];
  if (!sheet || sheet.rowCount < 2) {
    return [];
  }

  const headerRow = sheet.getRow(1);
  const headersByCol = new Map<number, string>();
  headerRow.eachCell((cell, colNumber) => {
    const h = normalizeHeader(cellToString(cell.value));
    if (h) headersByCol.set(colNumber, h);
  });

  const rows: Array<{ rowNumber: number; map: Record<string, string> }> = [];
  for (let r = 2; r <= sheet.rowCount; r += 1) {
    const row = sheet.getRow(r);
    const map: Record<string, string> = {};
    let hasAnyValue = false;
    headersByCol.forEach((header, colNumber) => {
      const val = cellToString(row.getCell(colNumber).value);
      if (val.length > 0) hasAnyValue = true;
      map[header] = val;
    });
    if (hasAnyValue) {
      rows.push({ rowNumber: r, map });
    }
  }
  return rows;
}

export async function parseCie10WorkbookOrCsv(
  buffer: Buffer,
  filename: string,
): Promise<{ rows: ParsedCie10Row[]; errors: CatalogImportRowError[] }> {
  const lower = filename.toLowerCase();
  let rawRows: Array<{ rowNumber: number; map: Record<string, string> }> = [];

  if (lower.endsWith('.csv') || lower.endsWith('.txt')) {
    const matrix = parseCsvLines(buffer.toString('utf8'));
    if (matrix.length >= 2) {
      const headers = (matrix[0] ?? []).map(normalizeHeader);
      for (let i = 1; i < matrix.length; i += 1) {
        const line = matrix[i] ?? [];
        const map: Record<string, string> = {};
        let anyVal = false;
        headers.forEach((h, idx) => {
          const val = (line[idx] ?? '').trim();
          if (val) anyVal = true;
          if (h) map[h] = val;
        });
        if (anyVal) rawRows.push({ rowNumber: i + 1, map });
      }
    }
  } else {
    rawRows = await readWorksheetRows(buffer);
  }

  const rows: ParsedCie10Row[] = [];
  const errors: CatalogImportRowError[] = [];

  for (const item of rawRows) {
    const code = pickColumn(item.map, ['CODIGO', 'CODE', 'CIE10', 'CODIGO_CIE10']).toUpperCase();
    const description = pickColumn(item.map, [
      'DESCRIPCION',
      'DESCRIPTION',
      'DIAGNOSTICO',
      'NOMBRE',
    ]);

    if (!code || code.length < 2 || code.length > 10) {
      errors.push({
        rowNumber: item.rowNumber,
        message: `Código CIE-10 inválido ('${code || 'vacío'}', debe tener 2 a 10 caracteres)`,
      });
      continue;
    }
    if (!description || description.length > 400) {
      errors.push({
        rowNumber: item.rowNumber,
        message: `Descripción CIE-10 requerida (máx. 400 caracteres) para código '${code}'`,
      });
      continue;
    }

    const chapter = pickColumn(item.map, ['CAPITULO', 'CHAPTER']) || null;
    const parentCode = pickColumn(item.map, ['CODIGO_PADRE', 'PARENT_CODE', 'PADRE']) || null;
    const catalogVersion = pickColumn(item.map, ['VERSION', 'CATALOG_VERSION']) || null;
    const isSelectable = parseBooleanCell(
      pickColumn(item.map, ['SELECCIONABLE', 'IS_SELECTABLE']),
      true,
    );

    rows.push({
      code,
      description,
      chapter: chapter ? chapter.slice(0, 10) : null,
      parentCode: parentCode ? parentCode.toUpperCase().slice(0, 10) : null,
      catalogVersion: catalogVersion ? catalogVersion.slice(0, 30) : null,
      isSelectable,
    });
  }

  return { rows, errors };
}

function generateDeterministicMedicationCode(parts: {
  genericName: string;
  concentration: string;
  pharmaceuticalForm: string;
  presentation: string | null;
}): string {
  const key = [
    parts.genericName.toUpperCase(),
    parts.concentration.toUpperCase(),
    parts.pharmaceuticalForm.toUpperCase(),
    (parts.presentation ?? '').toUpperCase(),
  ].join('|');
  const hash = createHash('sha256').update(key).digest('hex').slice(0, 8).toUpperCase();
  const prefix = parts.genericName
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^A-Za-z0-9]/g, '')
    .toUpperCase()
    .slice(0, 6);
  return `MED-${prefix || 'ITEM'}-${hash}`;
}

export async function parseMedicationsWorkbook(
  buffer: Buffer,
): Promise<{ rows: ParsedMedicationRow[]; errors: CatalogImportRowError[] }> {
  const rawRows = await readWorksheetRows(buffer);
  const rows: ParsedMedicationRow[] = [];
  const errors: CatalogImportRowError[] = [];

  for (const item of rawRows) {
    const rawCatCode = pickColumn(item.map, ['CODIGO_CATEGORIA']).toUpperCase();
    const rawCatName = pickColumn(item.map, ['NOMBRE_CATEGORIA', 'CATEGORIA']).toUpperCase();
    const rawCode = pickColumn(item.map, [
      'CODIGO',
      'CODE',
      'CODIGO_DIGEMID',
      'CODIGO_MED',
      'CODIGO_PRODUCTO',
    ]);
    if (rawCatCode === 'TOTALES' || rawCode.toUpperCase() === 'TOTALES') {
      continue;
    }

    const genericName = pickColumn(item.map, [
      'MEDICAMENTO',
      'NOMBRE_GENERICO',
      'DCI',
      'GENERIC_NAME',
      'PRINCIPIO_ACTIVO',
      'NOMBRE_PRODUCTO',
    ]);
    const commercialName =
      pickColumn(item.map, ['NOMBRE_COMERCIAL', 'COMERCIAL', 'MARCA', 'COMMERCIAL_NAME']) || null;
    const presentation =
      pickColumn(item.map, ['PRESENTACION', 'PRESENTATION', 'DETALLE_MEMO']) || null;
    const concentration =
      pickColumn(item.map, ['CONCENTRACION', 'CONCENTRATION']) ||
      (pickColumn(item.map, ['NOMBRE_PRODUCTO']) ? 'Estándar' : '');
    const pharmaceuticalForm =
      pickColumn(item.map, ['FORMA_FARMACEUTICA', 'FORMA', 'PHARMACEUTICAL_FORM']) ||
      (pickColumn(item.map, ['NOMBRE_PRODUCTO']) ? 'Producto farmacéutico' : '');
    const administrationRoute =
      pickColumn(item.map, ['VIA', 'VIA_ADMINISTRACION', 'ADMINISTRATION_ROUTE']) || 'Oral';
    const isControlled = parseBooleanCell(
      pickColumn(item.map, ['CONTROLADO', 'IS_CONTROLLED']),
      rawCatName === 'MEDICAMENTOS CONTROLADOS',
    );
    const rawPrice = pickColumn(item.map, [
      'PRECIO_VENTA',
      'PRECIO_UNITARIO',
      'PRECIO_PUBLICO',
      'PRECIO',
      'P_VENTA',
      'PVENTA',
      'PRECIO_PEN',
      'UNIT_PRICE',
      'PRICE',
    ]);
    const cleanedPrice = rawPrice.replace(/[^0-9.,]/g, '').replace(',', '.');
    const parsedPriceNum = cleanedPrice ? Number.parseFloat(cleanedPrice) : Number.NaN;
    const unitPricePen =
      Number.isFinite(parsedPriceNum) && parsedPriceNum >= 0
        ? parsedPriceNum.toFixed(2)
        : null;

    if (!genericName) {
      errors.push({
        rowNumber: item.rowNumber,
        message: 'Falta el nombre del medicamento (columna MEDICAMENTO / NOMBRE_GENERICO)',
      });
      continue;
    }
    if (!concentration) {
      errors.push({
        rowNumber: item.rowNumber,
        message: `Falta la concentración para '${genericName}'`,
      });
      continue;
    }
    if (!pharmaceuticalForm) {
      errors.push({
        rowNumber: item.rowNumber,
        message: `Falta la forma farmacéutica para '${genericName}'`,
      });
      continue;
    }

    const code = (
      rawCode.toUpperCase() ||
      generateDeterministicMedicationCode({
        genericName,
        concentration,
        pharmaceuticalForm,
        presentation,
      })
    ).slice(0, 40);

    rows.push({
      code,
      genericName: genericName.slice(0, 200),
      commercialName: commercialName ? commercialName.slice(0, 200) : null,
      presentation: presentation ? presentation.slice(0, 150) : null,
      concentration: concentration.slice(0, 100),
      pharmaceuticalForm: pharmaceuticalForm.slice(0, 100),
      administrationRoute: administrationRoute.slice(0, 80),
      isControlled,
      unitPricePen,
    });
  }

  return { rows, errors };
}

export async function buildCie10TemplateWorkbook(): Promise<Buffer> {
  const workbook = new ExcelJS.Workbook();
  const sheet = workbook.addWorksheet('CIE10');
  sheet.columns = [
    { header: 'CODIGO', key: 'code', width: 14 },
    { header: 'DESCRIPCION', key: 'description', width: 55 },
    { header: 'CAPITULO', key: 'chapter', width: 14 },
    { header: 'CODIGO_PADRE', key: 'parentCode', width: 16 },
    { header: 'VERSION', key: 'version', width: 16 },
    { header: 'SELECCIONABLE', key: 'selectable', width: 16 },
  ];
  sheet.getRow(1).font = { bold: true };
  const arrayBuffer = await workbook.xlsx.writeBuffer();
  return Buffer.from(arrayBuffer);
}

export async function buildMedicationsTemplateWorkbook(): Promise<Buffer> {
  const workbook = new ExcelJS.Workbook();
  const sheet = workbook.addWorksheet('Medicamentos');
  sheet.columns = [
    { header: 'CODIGO', key: 'code', width: 16 },
    { header: 'MEDICAMENTO', key: 'genericName', width: 32 },
    { header: 'NOMBRE_COMERCIAL', key: 'commercialName', width: 24 },
    { header: 'PRESENTACION', key: 'presentation', width: 24 },
    { header: 'CONCENTRACION', key: 'concentration', width: 18 },
    { header: 'FORMA_FARMACEUTICA', key: 'pharmaceuticalForm', width: 24 },
    { header: 'VIA', key: 'administrationRoute', width: 18 },
    { header: 'CONTROLADO', key: 'isControlled', width: 14 },
  ];
  sheet.getRow(1).font = { bold: true };
  const arrayBuffer = await workbook.xlsx.writeBuffer();
  return Buffer.from(arrayBuffer);
}
