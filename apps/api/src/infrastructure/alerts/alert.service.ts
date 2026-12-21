import { Injectable } from '@nestjs/common';
import { InjectPinoLogger, PinoLogger } from 'nestjs-pino';
import { AppConfig } from '../../config/app-config.js';

const TIMEOUT_MS = 5000;

/**
 * Tells a person that something needs them, through ALERT_WEBHOOK_URL. The message is sent
 * as both `text` (Slack and most others) and `content` (Discord). Alerts must never hold
 * personal data: ids and amounts only.
 */
@Injectable()
export class AlertService {
  constructor(
    private readonly config: AppConfig,
    @InjectPinoLogger(AlertService.name) private readonly logger: PinoLogger,
  ) {}

  /**
   * Sends an alert. Never throws: a failed alert is logged, and what caused it is already
   * in the error log.
   *
   * @param title - What happened, e.g. "Payment needs manual attention".
   * @param fields - Ids and values that help find it, without personal data.
   * @returns Resolves once the alert is sent, failed, or there is nowhere to send it.
   */
  async send(title: string, fields: Record<string, string | number | null>): Promise<void> {
    const url = this.config.env.ALERT_WEBHOOK_URL;
    if (!url) return;
    const details = Object.entries(fields).map(([name, value]) => `${name}: ${value ?? '-'}`);
    const text = [`Cartizen: ${title}`, ...details].join('\n');
    try {
      const response = await fetch(url, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ text, content: text }),
        signal: AbortSignal.timeout(TIMEOUT_MS),
      });
      if (!response.ok) throw new Error(`The alert webhook answered ${response.status}`);
    } catch (error) {
      this.logger.warn({ err: error, title }, 'Could not send an alert');
    }
  }
}
