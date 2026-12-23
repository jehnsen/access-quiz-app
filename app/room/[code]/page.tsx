import type { Metadata } from 'next';
import { Room } from '@/components/room/room';
import { normalizeRoomCode } from '@/lib/game/room-code';

interface RoomPageProps {
  params: Promise<{ code: string }>;
}

async function roomCode({ params }: RoomPageProps): Promise<string> {
  return normalizeRoomCode(decodeURIComponent((await params).code)).slice(0, 12);
}

export async function generateMetadata(props: RoomPageProps): Promise<Metadata> {
  return { title: `Room ${await roomCode(props)}`, robots: { index: false } };
}

export default async function RoomPage(props: RoomPageProps) {
  return <Room code={await roomCode(props)} />;
}
