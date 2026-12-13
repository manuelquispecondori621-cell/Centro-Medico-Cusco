import { BadRequestException } from '@nestjs/common';
import { IdentityDocumentType } from '@prisma/client';

export interface NormalizedIdentifier {
  identifierType: IdentityDocumentType;
  identifierNumber: string;
  issuingCountry: string;
}

export function normalizeAndValidateIdentifier(
  identifierType: IdentityDocumentType,
  rawNumber: string,
  rawCountry?: string,
): NormalizedIdentifier {
  const identifierNumber = rawNumber.trim().toUpperCase().replace(/\s+/g, '');
  const issuingCountry = (rawCountry?.trim().toUpperCase() || 'PER').slice(0, 3);

  if (identifierNumber.length === 0) {
    throw new BadRequestException('El número de documento es obligatorio');
  }

  switch (identifierType) {
    case IdentityDocumentType.DNI:
      if (issuingCountry === 'PER' && !/^\d{8}$/.test(identifierNumber)) {
        throw new BadRequestException(
          'El DNI peruano debe contener exactamente 8 dígitos numéricos',
        );
      }
      if (!/^[A-Z0-9]{6,15}$/.test(identifierNumber)) {
        throw new BadRequestException('Formato de DNI inválido');
      }
      break;
    case IdentityDocumentType.CARNET_EXTRANJERIA:
      if (!/^[A-Z0-9]{6,12}$/.test(identifierNumber)) {
        throw new BadRequestException(
          'El Carnet de Extranjería (CE) debe contener entre 6 y 12 caracteres alfanuméricos',
        );
      }
      break;
    case IdentityDocumentType.PASSPORT:
    case IdentityDocumentType.PTP_CPP:
    case IdentityDocumentType.BIRTH_CERTIFICATE:
      if (!/^[A-Z0-9-]{4,25}$/.test(identifierNumber)) {
        throw new BadRequestException(
          `El número de documento para ${identifierType} tiene un formato inválido`,
        );
      }
      break;
    case IdentityDocumentType.UNIDENTIFIED_TEMP:
      if (!/^[A-Z0-9-]{4,40}$/.test(identifierNumber)) {
        throw new BadRequestException('Formato de identificador temporal inválido');
      }
      break;
  }

  return { identifierType, identifierNumber, issuingCountry };
}
