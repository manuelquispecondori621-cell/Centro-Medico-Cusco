import type * as React from 'react';
import { AncillaryOrderDetailPage } from '@/components/clinical/ancillary-order-detail-page';

export default function ImagingOrderDetailRoute(): React.JSX.Element {
  return <AncillaryOrderDetailPage domain="IMAGENES" />;
}
