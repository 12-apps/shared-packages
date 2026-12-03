import { ChannelMediaFailure, DEFAULT_MEDIA_TIMEOUT_MS, type ChannelMedia } from "../core/channel";
import type { BaileysLogger, BaileysMessage, BaileysModule } from "./baileys-port";
import { longNumber, unwrapMessage } from "./normalize";

/**
 * Inbound audio, for `fetchMedia`. A Baileys media message is downloaded from
 * the message itself (its URL and media key), so the session keeps the most
 * recent audio messages IN MEMORY, by message id, and nothing else: the media
 * key never reaches the inbox or the host's database. After a restart an
 * older audio is `NOT_FOUND`.
 */
export class AudioCache<Msg extends BaileysMessage> {
  private readonly messages = new Map<string, Msg>();

  constructor(private readonly size: number) {}

  /** Keep `message` if it is an audio. The oldest is dropped past the size. */
  remember(message: Msg): void {
    const id = message.key?.id;
    if (!id || !audioOf(message)) return;
    this.messages.set(id, message);
    while (this.messages.size > this.size) this.messages.delete(this.messages.keys().next().value as string);
  }

  get(id: string): Msg | undefined {
    return this.messages.get(id);
  }
}

/** The audio content of a message, unwrapped, or null. */
export function audioOf(message: BaileysMessage): Record<string, unknown> | null {
  const audio = unwrapMessage(message.message).audioMessage;
  return typeof audio === "object" && audio !== null ? (audio as Record<string, unknown>) : null;
}

async function withDeadline<T>(work: Promise<T>, ms: number): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const deadline = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new ChannelMediaFailure("TIMEOUT", `media download passed its ${ms} ms deadline`)), ms);
  });
  try {
    return await Promise.race([work, deadline]);
  } finally {
    clearTimeout(timer);
  }
}

function refuseOverCap(size: number | null, maxBytes: number, what: "declares" | "is"): void {
  if (size !== null && size > maxBytes) throw new ChannelMediaFailure("TOO_LARGE", `the media ${what} ${size} bytes, over ${maxBytes}`);
}

export interface DownloadAudioInput<Msg extends BaileysMessage> {
  baileys: Pick<BaileysModule<unknown, Msg>, "downloadMediaMessage">;
  message: Msg | undefined;
  maxBytes: number;
  timeoutMs?: number | undefined;
  logger?: BaileysLogger | undefined;
  reupload?: ((message: Msg) => Promise<Msg>) | undefined;
}

/** Download one cached audio into memory. Throws `ChannelMediaFailure`; never stores anything. */
export async function downloadAudio<Msg extends BaileysMessage>(input: DownloadAudioInput<Msg>): Promise<ChannelMedia> {
  const audio = input.message ? audioOf(input.message) : null;
  if (!input.message || !audio) throw new ChannelMediaFailure("NOT_FOUND", "no recent audio with this id in this session");
  refuseOverCap(longNumber(audio.fileLength as number | null), input.maxBytes, "declares");
  const ctx = {
    ...(input.logger ? { logger: input.logger } : {}),
    ...(input.reupload ? { reuploadRequest: input.reupload } : {}),
  };
  const bytes = await withDeadline(input.baileys.downloadMediaMessage(input.message, "buffer", {}, ctx), input.timeoutMs ?? DEFAULT_MEDIA_TIMEOUT_MS).catch(
    (error: unknown) => {
      throw error instanceof ChannelMediaFailure ? error : new ChannelMediaFailure("DOWNLOAD_FAILED", "the media could not be downloaded");
    },
  );
  refuseOverCap(bytes.length, input.maxBytes, "is");
  const mimeType = typeof audio.mimetype === "string" && audio.mimetype ? audio.mimetype : "application/octet-stream";
  return { bytes: new Uint8Array(bytes), mimeType, size: bytes.length };
}
