import type { Metadata } from 'next';
import { Room } from '@/components/room/room';
import { normalizeRoomCode, ROOM_CODE_MAX_LENGTH } from '@/lib/game/room-code';

interface RoomPageProps {
  params: Promise<{ code: string }>;
}

async function roomCode({ params }: RoomPageProps): Promise<string> {
  // One over the limit, so a code that is too long cannot turn into a valid one.
  return normalizeRoomCode(decodeURIComponent((await params).code)).slice(0, ROOM_CODE_MAX_LENGTH + 1);
}

export async function generateMetadata(props: RoomPageProps): Promise<Metadata> {
  return { title: `Room ${await roomCode(props)}`, robots: { index: false } };
}

export default async function RoomPage(props: RoomPageProps) {
  return <Room code={await roomCode(props)} />;
}
