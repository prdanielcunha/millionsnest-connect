import { execFile } from 'node:child_process';
import { access, constants, mkdtemp, readFile, rm, stat, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { isAbsolute, join } from 'node:path';
import { promisify } from 'node:util';

const exec = promisify(execFile);
const MAX_SECONDS = 30;

export function createLocalWhatsAppVoiceTranscriber(env: NodeJS.ProcessEnv) {
  if (env.CONNECT_WHATSAPP_LOCAL_AUDIO_ENABLED !== 'true') return undefined;
  const paths = {
    ffmpeg: env.CONNECT_WHATSAPP_FFMPEG_PATH?.trim() ?? '',
    whisper: env.CONNECT_WHATSAPP_WHISPER_PATH?.trim() ?? '',
    model: env.CONNECT_WHATSAPP_WHISPER_MODEL_PATH?.trim() ?? '',
  };
  if (!Object.values(paths).every(isAbsolute)) return undefined;
  let busy = false;

  return async (audio: Buffer): Promise<string> => {
    if (busy) throw new Error('WHATSAPP_AUDIO_LOCAL_BUSY');
    busy = true;
    let directory = '';
    const execOptions = {
      maxBuffer: 64 * 1024, killSignal: 'SIGKILL' as const,
      env: { PATH: '/usr/bin:/bin', LANG: 'C.UTF-8' },
    };
    try {
      await Promise.all([
        access(paths.ffmpeg, constants.X_OK),
        access(paths.whisper, constants.X_OK),
        access(paths.model, constants.R_OK),
      ]);
      directory = await mkdtemp(join(tmpdir(), 'connect-wa-audio-'));
      const source = join(directory, 'voice.ogg');
      const wav = join(directory, 'voice.wav');
      const output = join(directory, 'transcript');
      await writeFile(source, audio, { mode: 0o600 });
      await exec(paths.ffmpeg, [
        '-nostdin', '-hide_banner', '-loglevel', 'error', '-protocol_whitelist', 'file,pipe',
        '-f', 'ogg', '-i', source, '-map', '0:a:0', '-vn', '-sn', '-dn',
        '-t', String(MAX_SECONDS + 1), '-ac', '1', '-ar', '16000', '-c:a', 'pcm_s16le', wav,
      ], { ...execOptions, cwd: directory, timeout: 4000 });
      if ((await stat(wav)).size > MAX_SECONDS * 32_000 + 1024) throw new Error('WHATSAPP_AUDIO_TOO_LONG');

      await exec(paths.whisper, [
        '-m', paths.model, '-f', wav, '-l', 'auto', '-t', '2',
        '-nt', '-np', '-otxt', '-of', output,
      ], { ...execOptions, cwd: directory, timeout: 16_000 });
      const transcript = (await readFile(output + '.txt', 'utf8')).replace(/\s+/g, ' ').trim();
      if (!transcript || transcript.length > 1000 || /^[\[({][^\])}]+[\])}]$/.test(transcript)) {
        throw new Error('WHATSAPP_AUDIO_NOT_UNDERSTOOD');
      }
      return transcript;
    } finally {
      busy = false;
      if (directory) await rm(directory, { recursive: true, force: true });
    }
  };
}
