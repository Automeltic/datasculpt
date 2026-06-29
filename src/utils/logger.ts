import pino, { type Logger as PinoLogger } from 'pino';

let currentLogger: PinoLogger;

export function initLogger(
  level: string = process.env.DATASCULPT_LOG_LEVEL ?? 'info'
): PinoLogger {
  currentLogger = pino({
    name: 'datasculpt',
    level,
    transport:
      process.stdout.isTTY && !process.env.CI
        ? {
            target: 'pino-pretty',
            options: { colorize: true, translateTime: 'HH:MM:ss' },
          }
        : undefined,
  });
  return currentLogger;
}

export function getLogger(): PinoLogger {
  if (!currentLogger) {
    return initLogger();
  }
  return currentLogger;
}

export function setLogLevel(level: string): void {
  currentLogger = currentLogger ?? initLogger();
  currentLogger.level = level;
}