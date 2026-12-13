import { redirect } from 'next/navigation';

export default function PanelIndexPage(): never {
  redirect('/panel/dashboard');
}
