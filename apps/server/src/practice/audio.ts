import { DeleteObjectCommand, GetObjectCommand, HeadObjectCommand, S3Client } from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import { EgressClient, EgressStatus, EncodedFileOutput, EncodedFileType, S3Upload } from 'livekit-server-sdk';

import type { PracticeConfig } from './handlers.ts';

/** Where a recording stands. `startedAt` is null when LiveKit no longer knows it. */
export type Recording = { state: 'recording' } | { state: 'failed' } | { state: 'ready'; startedAt: Date | null };

/** Records a practice call's sound, both voices in one file, and gives it back. */
export interface PracticeAudio {
  /** Starts recording a room into the file, and gives the recording's id. */
  start(room: string, file: string): Promise<string>;
  look(recordingId: string, file: string): Promise<Recording>;
  /** An address that plays the file for `AUDIO_LINK_SECONDS`. */
  link(file: string): Promise<string>;
  remove(file: string): Promise<void>;
}

export const AUDIO_LINK_SECONDS = 60 * 60;

/** What is used of LiveKit's recorder. */
type Recorder = Pick<EgressClient, 'startRoomCompositeEgress' | 'listEgress'>;

/**
 * LiveKit records the room and writes the file straight to Cloudflare R2, so
 * LiveKit keeps no copy. On with PRACTICE_AUDIO_R2_BUCKET,
 * PRACTICE_AUDIO_R2_ACCOUNT_ID, PRACTICE_AUDIO_R2_ACCESS_KEY_ID and
 * PRACTICE_AUDIO_R2_SECRET_ACCESS_KEY; null, and calls keep no sound, unless
 * all four are set. They are apart from the follow-up pages' R2_* because
 * LiveKit is given this key: it should reach this one bucket only.
 */
export function practiceAudioFromEnv(
  env: NodeJS.ProcessEnv,
  practice: PracticeConfig | null,
  recorder: Recorder | null = practice && new EgressClient(practice.url, practice.apiKey, practice.apiSecret),
): PracticeAudio | null {
  const bucket = env.PRACTICE_AUDIO_R2_BUCKET?.trim();
  const account = env.PRACTICE_AUDIO_R2_ACCOUNT_ID?.trim();
  const accessKeyId = env.PRACTICE_AUDIO_R2_ACCESS_KEY_ID?.trim();
  const secretAccessKey = env.PRACTICE_AUDIO_R2_SECRET_ACCESS_KEY?.trim();
  if (!recorder || !bucket || !account || !accessKeyId || !secretAccessKey) return null;
  const endpoint = `https://${account}.r2.cloudflarestorage.com`;
  const s3 = new S3Client({ region: 'auto', endpoint, forcePathStyle: true, credentials: { accessKeyId, secretAccessKey } });

  return {
    async start(room, file) {
      const output = new EncodedFileOutput({
        fileType: EncodedFileType.MP3,
        filepath: file,
        disableManifest: true,
        output: { case: 's3', value: new S3Upload({ accessKey: accessKeyId, secret: secretAccessKey, region: 'auto', endpoint, bucket, forcePathStyle: true }) },
      });
      return (await recorder.startRoomCompositeEgress(room, output, { audioOnly: true })).egressId;
    },

    async look(recordingId, file) {
      const [info] = await recorder.listEgress({ egressId: recordingId });
      if (info && [EgressStatus.EGRESS_STARTING, EgressStatus.EGRESS_ACTIVE, EgressStatus.EGRESS_ENDING].includes(info.status)) return { state: 'recording' };
      if (info && info.status !== EgressStatus.EGRESS_COMPLETE && info.status !== EgressStatus.EGRESS_LIMIT_REACHED) return { state: 'failed' };
      const saved = await s3.send(new HeadObjectCommand({ Bucket: bucket, Key: file })).then(
        () => true,
        (error: { $metadata?: { httpStatusCode?: number } }) => {
          if (error.$metadata?.httpStatusCode === 404) return false;
          throw error;
        },
      );
      if (!saved) return { state: 'failed' };
      // LiveKit counts in nanoseconds.
      const startedAt = info?.fileResults[0]?.startedAt;
      return { state: 'ready', startedAt: startedAt ? new Date(Number(startedAt / 1_000_000n)) : null };
    },

    link: (file) => getSignedUrl(s3, new GetObjectCommand({ Bucket: bucket, Key: file }), { expiresIn: AUDIO_LINK_SECONDS }),

    async remove(file) {
      await s3.send(new DeleteObjectCommand({ Bucket: bucket, Key: file }));
    },
  };
}
