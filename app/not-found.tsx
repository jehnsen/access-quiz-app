import { ButtonLink } from '@/components/ui/button';
import { StatusScreen } from '@/components/ui/status-screen';

export default function NotFound() {
  return (
    <StatusScreen title="Nothing here" text="That page does not exist.">
      <ButtonLink href="/">Go to the start page</ButtonLink>
    </StatusScreen>
  );
}
