import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  Req,
} from '@nestjs/common';
import { ApiCookieAuth, ApiOperation, ApiSecurity, ApiTags } from '@nestjs/swagger';
import type { Request } from 'express';
import type { AuthenticatedPrincipal } from '../../common/security/authenticated-principal.interface';
import {
  CurrentUser,
  RequireAnyPermission,
  RequirePermissions,
} from '../../common/security/security.decorators';
import { CashReportsService } from './cash-reports.service';
import { CashService } from './cash.service';
import {
  ApplyObligationDiscountDto,
  CancelObligationDto,
  CloseCashClosureDto,
  CreateAppointmentObligationDto,
  CreateCashMovementDto,
  CreateDirectSaleObligationDto,
  CreateDoctorSettlementDto,
  CreateTariffServiceDto,
  FinancialReportQueryDto,
  OpenCashClosureDto,
  PayObligationDto,
  QueryCashClosuresDto,
  QueryDoctorSettlementsDto,
  QueryObligationsDto,
  QueryPaymentsDto,
  QueryTariffDto,
  RefundPaymentDto,
  UpdateDoctorSettlementStatusDto,
  UpdateTariffServiceDto,
  VoidPaymentDto,
} from './dto/cash.dto';

@ApiTags('Cash, Payments, Closures & Financial Reports (PEN)')
@ApiCookieAuth('clinica_sid')
@Controller('cash')
export class CashController {
  constructor(
    private readonly cashService: CashService,
    private readonly reportsService: CashReportsService,
  ) {}

  // ============================================================================
  // MÉTODOS DE PAGO, CAJAS Y TARIFARIO
  // ============================================================================

  @Get('lookup-attention')
  @RequireAnyPermission('payments.manage', 'cash.open_close', 'appointments.read')
  @ApiOperation({
    summary:
      'Buscar paciente y atención por N° de atención (CIT-...), ticket de cola (T-001), HC o DNI para cobro rápido en caja',
  })
  async lookupAttention(@Query('code') code: string) {
    return this.cashService.lookupAttentionForCash(code ?? '');
  }

  @Get('ready-to-charge')
  @RequireAnyPermission('payments.manage', 'cash.open_close')
  @ApiOperation({
    summary:
      'Alertas en tiempo real de pacientes cuya consulta fue finalizada o tienen receta pendiente de cobro hoy',
  })
  async listReadyToCharge() {
    return this.cashService.listReadyToCharge();
  }

  @Get('payment-methods')
  @RequireAnyPermission('payments.manage', 'cash.open_close', 'settlements.manage')
  @ApiOperation({
    summary: 'Listar métodos de pago activos (Efectivo, Yape, Plin, POS, Transferencia)',
  })
  async listPaymentMethods() {
    return this.cashService.listPaymentMethods();
  }

  @Get('registers')
  @RequireAnyPermission('cash.open_close', 'payments.manage', 'settlements.manage')
  @ApiOperation({ summary: 'Listar cajas registradoras y su turno abierto vigente' })
  async listRegisters() {
    return this.cashService.listCashRegisters();
  }

  @Get('tariff')
  @RequireAnyPermission(
    'payments.manage',
    'cash.open_close',
    'settlements.manage',
    'appointments.read',
  )
  @ApiOperation({ summary: 'Consultar tarifario de servicios en PEN' })
  async listTariff(@Query() query: QueryTariffDto) {
    return this.cashService.listTariff(query);
  }

  @Post('tariff')
  @RequirePermissions('settlements.manage')
  @ApiSecurity('csrf-token')
  @ApiOperation({ summary: 'Crear nuevo servicio en el tarifario (solo Administrador)' })
  async createTariff(
    @Body() dto: CreateTariffServiceDto,
    @CurrentUser() actor: AuthenticatedPrincipal,
    @Req() request: Request,
  ) {
    return this.cashService.createTariffService(dto, actor, request);
  }

  @Patch('tariff/:id')
  @RequirePermissions('settlements.manage')
  @ApiSecurity('csrf-token')
  @ApiOperation({ summary: 'Actualizar servicio del tarifario (solo Administrador)' })
  async updateTariff(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateTariffServiceDto,
    @CurrentUser() actor: AuthenticatedPrincipal,
    @Req() request: Request,
  ) {
    return this.cashService.updateTariffService(id, dto, actor, request);
  }

  // ============================================================================
  // APERTURA, MOVIMIENTOS Y CIERRE DE CAJA
  // ============================================================================

  @Get('closures')
  @RequireAnyPermission('cash.open_close', 'payments.manage', 'settlements.manage')
  @ApiOperation({ summary: 'Listar turnos y cierres de caja' })
  async listClosures(@Query() query: QueryCashClosuresDto) {
    return this.cashService.listCashClosures(query);
  }

  @Post('closures/open')
  @RequirePermissions('cash.open_close')
  @ApiSecurity('csrf-token')
  @ApiOperation({ summary: 'Abrir turno de caja con fondo inicial en efectivo (PEN)' })
  async openClosure(
    @Body() dto: OpenCashClosureDto,
    @CurrentUser() actor: AuthenticatedPrincipal,
    @Req() request: Request,
  ) {
    return this.cashService.openCashClosure(dto, actor, request);
  }

  @Get('closures/:id')
  @RequireAnyPermission('cash.open_close', 'payments.manage', 'settlements.manage')
  @ApiOperation({
    summary: 'Detalle de turno/cierre de caja con movimientos y desglose por método',
  })
  async getClosure(@Param('id', ParseUUIDPipe) id: string) {
    return this.cashService.getCashClosureDetail(id);
  }

  @Post('closures/:id/movements')
  @RequirePermissions('cash.open_close')
  @ApiSecurity('csrf-token')
  @ApiOperation({ summary: 'Registrar ingreso manual, egreso, retiro o ajuste en turno abierto' })
  async createMovement(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: CreateCashMovementDto,
    @CurrentUser() actor: AuthenticatedPrincipal,
    @Req() request: Request,
  ) {
    return this.cashService.createCashMovement(id, dto, actor, request);
  }

  @Post('closures/:id/close')
  @RequirePermissions('cash.open_close')
  @ApiSecurity('csrf-token')
  @ApiOperation({
    summary: 'Cerrar caja, calcular diferencia exacta (faltante/sobrante) y bloquear movimientos',
  })
  async closeClosure(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: CloseCashClosureDto,
    @CurrentUser() actor: AuthenticatedPrincipal,
    @Req() request: Request,
  ) {
    return this.cashService.closeCashClosure(id, dto, actor, request);
  }

  // ============================================================================
  // OBLIGACIONES (COBROS POR CITA Y VENTAS DIRECTAS)
  // ============================================================================

  @Get('obligations')
  @RequireAnyPermission('payments.manage', 'cash.open_close', 'settlements.manage')
  @ApiOperation({ summary: 'Listar obligaciones financieras (cobros por cita y ventas directas)' })
  async listObligations(@Query() query: QueryObligationsDto) {
    return this.cashService.listObligations(query);
  }

  @Get('obligations/:id')
  @RequireAnyPermission('payments.manage', 'cash.open_close', 'settlements.manage')
  @ApiOperation({ summary: 'Detalle de obligación financiera con pagos independientes asignados' })
  async getObligation(@Param('id', ParseUUIDPipe) id: string) {
    return this.cashService.getObligationDetail(id);
  }

  @Post('obligations/appointment')
  @RequirePermissions('payments.manage')
  @ApiSecurity('csrf-token')
  @ApiOperation({
    summary: 'Crear obligación financiera por cita médica (sin alterar estado clínico)',
  })
  async createAppointmentObligation(
    @Body() dto: CreateAppointmentObligationDto,
    @CurrentUser() actor: AuthenticatedPrincipal,
    @Req() request: Request,
  ) {
    return this.cashService.createAppointmentObligation(dto, actor, request);
  }

  @Post('obligations/direct-sale')
  @RequirePermissions('payments.manage')
  @ApiSecurity('csrf-token')
  @ApiOperation({ summary: 'Crear obligación por venta directa o servicio auxiliar sin cita' })
  async createDirectSaleObligation(
    @Body() dto: CreateDirectSaleObligationDto,
    @CurrentUser() actor: AuthenticatedPrincipal,
    @Req() request: Request,
  ) {
    return this.cashService.createDirectSaleObligation(dto, actor, request);
  }

  @Patch('obligations/:id/discount')
  @RequirePermissions('payments.manage')
  @ApiSecurity('csrf-token')
  @ApiOperation({ summary: 'Aplicar o actualizar descuento justificado sobre una obligación' })
  async applyDiscount(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: ApplyObligationDiscountDto,
    @CurrentUser() actor: AuthenticatedPrincipal,
    @Req() request: Request,
  ) {
    return this.cashService.applyObligationDiscount(id, dto, actor, request);
  }

  @Post('obligations/:id/cancel')
  @RequirePermissions('payments.manage')
  @ApiSecurity('csrf-token')
  @ApiOperation({ summary: 'Cancelar obligación financiera sin pagos vigentes' })
  async cancelObligation(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: CancelObligationDto,
    @CurrentUser() actor: AuthenticatedPrincipal,
    @Req() request: Request,
  ) {
    return this.cashService.cancelObligation(id, dto, actor, request);
  }

  @Post('obligations/:id/pay')
  @RequirePermissions('payments.manage')
  @ApiSecurity('csrf-token')
  @ApiOperation({
    summary:
      'Registrar pago completo, parcial o combinado (crea 1 pago independiente por cada medio de pago)',
  })
  async payObligation(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: PayObligationDto,
    @CurrentUser() actor: AuthenticatedPrincipal,
    @Req() request: Request,
  ) {
    return this.cashService.payObligation(id, dto, actor, request);
  }

  // ============================================================================
  // PAGOS, ANULACIONES Y DEVOLUCIONES
  // ============================================================================

  @Get('payments')
  @RequireAnyPermission('payments.manage', 'cash.open_close', 'settlements.manage')
  @ApiOperation({ summary: 'Listar pagos registrados con filtros por fecha, método y estado' })
  async listPayments(@Query() query: QueryPaymentsDto) {
    return this.cashService.listPayments(query);
  }

  @Post('payments/:id/void')
  @RequirePermissions('payments.manage')
  @ApiSecurity('csrf-token')
  @ApiOperation({ summary: 'Anulación justificada de pago en turno de caja abierto' })
  async voidPayment(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: VoidPaymentDto,
    @CurrentUser() actor: AuthenticatedPrincipal,
    @Req() request: Request,
  ) {
    return this.cashService.voidPayment(id, dto, actor, request);
  }

  @Post('payments/:id/refund')
  @RequirePermissions('payments.manage')
  @ApiSecurity('csrf-token')
  @ApiOperation({ summary: 'Devolución total o parcial justificada de un pago' })
  async refundPayment(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: RefundPaymentDto,
    @CurrentUser() actor: AuthenticatedPrincipal,
    @Req() request: Request,
  ) {
    return this.cashService.refundPayment(id, dto, actor, request);
  }

  @Post('payments/:id/retry-electronic-billing')
  @RequirePermissions('payments.manage')
  @ApiSecurity('csrf-token')
  @ApiOperation({
    summary:
      'Reintentar envío de comprobante electrónico a SUNAT para pagos en estado PENDING o ERROR (idempotente)',
  })
  async retryElectronicBilling(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() actor: AuthenticatedPrincipal,
    @Req() request: Request,
  ) {
    return this.cashService.retryElectronicBilling(id, actor, request);
  }

  // ============================================================================
  // LIQUIDACIÓN DE HONORARIOS MÉDICOS
  // ============================================================================

  @Get('settlements')
  @RequireAnyPermission('settlements.manage', 'payments.manage')
  @ApiOperation({ summary: 'Listar liquidaciones de honorarios médicos' })
  async listSettlements(@Query() query: QueryDoctorSettlementsDto) {
    return this.cashService.listDoctorSettlements(query);
  }

  @Post('settlements')
  @RequirePermissions('settlements.manage')
  @ApiSecurity('csrf-token')
  @ApiOperation({ summary: 'Generar liquidación de honorarios médicos para un periodo' })
  async createSettlement(
    @Body() dto: CreateDoctorSettlementDto,
    @CurrentUser() actor: AuthenticatedPrincipal,
    @Req() request: Request,
  ) {
    return this.cashService.createDoctorSettlement(dto, actor, request);
  }

  @Patch('settlements/:id/status')
  @RequirePermissions('settlements.manage')
  @ApiSecurity('csrf-token')
  @ApiOperation({ summary: 'Aprobar, marcar como pagada o cancelar una liquidación médica' })
  async updateSettlementStatus(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateDoctorSettlementStatusDto,
    @CurrentUser() actor: AuthenticatedPrincipal,
    @Req() request: Request,
  ) {
    return this.cashService.updateDoctorSettlementStatus(id, dto, actor, request);
  }

  // ============================================================================
  // 8 REPORTES FINANCIEROS REALES SOBRE POSTGRESQL
  // ============================================================================

  @Get('reports/daily-income')
  @RequireAnyPermission('payments.manage', 'cash.open_close', 'settlements.manage')
  @ApiOperation({ summary: 'Reporte 1: Ingresos por día (PEN)' })
  async reportDailyIncome(@Query() query: FinancialReportQueryDto) {
    return this.reportsService.getDailyIncomeReport(query);
  }

  @Get('reports/income-by-method')
  @RequireAnyPermission('payments.manage', 'cash.open_close', 'settlements.manage')
  @ApiOperation({
    summary: 'Reporte 2: Ingresos por método de pago (Efectivo, Yape, Plin, POS, Transferencia)',
  })
  async reportIncomeByMethod(@Query() query: FinancialReportQueryDto) {
    return this.reportsService.getIncomeByMethodReport(query);
  }

  @Get('reports/doctor-production')
  @RequireAnyPermission('payments.manage', 'cash.open_close', 'settlements.manage')
  @ApiOperation({ summary: 'Reporte 3: Producción y honorarios por médico' })
  async reportDoctorProduction(@Query() query: FinancialReportQueryDto) {
    return this.reportsService.getDoctorProductionReport(query);
  }

  @Get('reports/top-services')
  @RequireAnyPermission('payments.manage', 'cash.open_close', 'settlements.manage')
  @ApiOperation({ summary: 'Reporte 4: Servicios más utilizados' })
  async reportTopServices(@Query() query: FinancialReportQueryDto) {
    return this.reportsService.getTopServicesReport(query);
  }

  @Get('reports/pending-payments')
  @RequireAnyPermission('payments.manage', 'cash.open_close', 'settlements.manage')
  @ApiOperation({ summary: 'Reporte 5: Pagos pendientes (deudas pendientes y parciales)' })
  async reportPendingPayments(@Query() query: FinancialReportQueryDto) {
    return this.reportsService.getPendingPaymentsReport(query);
  }

  @Get('reports/cash-closures')
  @RequireAnyPermission('payments.manage', 'cash.open_close', 'settlements.manage')
  @ApiOperation({ summary: 'Reporte 6: Cierres de caja' })
  async reportCashClosures(@Query() query: FinancialReportQueryDto) {
    return this.reportsService.getCashClosuresReport(query);
  }

  @Get('reports/cash-differences')
  @RequireAnyPermission('payments.manage', 'cash.open_close', 'settlements.manage')
  @ApiOperation({ summary: 'Reporte 7: Diferencias de caja (faltantes y sobrantes)' })
  async reportCashDifferences(@Query() query: FinancialReportQueryDto) {
    return this.reportsService.getCashDifferencesReport(query);
  }

  @Get('reports/unsettled-fees')
  @RequireAnyPermission('payments.manage', 'cash.open_close', 'settlements.manage')
  @ApiOperation({ summary: 'Reporte 8: Honorarios médicos pendientes por liquidar' })
  async reportUnsettledFees(@Query() query: FinancialReportQueryDto) {
    return this.reportsService.getUnsettledFeesReport(query);
  }
}
