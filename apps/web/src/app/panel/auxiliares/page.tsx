import { redirect } from 'next/navigation';

export default function LegacyAuxiliaresRedirect(): never {
  redirect('/panel/laboratorio');
}
