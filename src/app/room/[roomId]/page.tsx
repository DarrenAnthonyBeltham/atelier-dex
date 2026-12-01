import { Suspense } from 'react';
import RoomClient from './RoomClient';

export default async function RoomPage({
  params,
}: {
  params: Promise<{ roomId: string }>;
}) {
  const { roomId } = await params;

  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-slate-950 text-white flex items-center justify-center">
          Loading arena...
        </div>
      }
    >
      <RoomClient roomId={roomId} />
    </Suspense>
  );
}