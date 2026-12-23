'use client';

import { Button } from '@/components/ui/button';
import { StatusScreen } from '@/components/ui/status-screen';

export default function ErrorPage() {
  return (
    <StatusScreen title="This screen crashed" text="Your place in the game is safe. Reload to get back in.">
      <Button onClick={() => window.location.reload()}>Reload</Button>
    </StatusScreen>
  );
}
