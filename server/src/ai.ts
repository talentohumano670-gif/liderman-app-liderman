/**
 * Claude API client for Liderbot.
 *
 * - Model: `LIDERBOT_MODEL` (default `claude-sonnet-5-5`), key: `ANTHROPIC_API_KEY`. Without a key the AI is off
 *   and Liderbot uses its rule-based answers.
 * - Manual tool loop so every tool runs server-side bound to the authenticated user (the model never chooses
 *   whose data it touches; tools take no user identifiers).
 * - Server-side refusal fallback enabled (`fallbacks: "default"`), low effort for a fast chat assistant.
 */
import Anthropic from '@anthropic-ai/sdk';

export const aiModel = () => process.env.LIDERBOT_MODEL || 'claude-sonnet-5-5';
export const aiEnabled = () => !!process.env.ANTHROPIC_API_KEY || !!testClient;

/** Minimal surface used here, so tests can inject a fake client. */
export interface AiClient {
  beta: { messages: { create: (body: Anthropic.Beta.Messages.MessageCreateParamsNonStreaming, opts?: Anthropic.RequestOptions) => Promise<Anthropic.Beta.Messages.BetaMessage> } };
}

let client: AiClient | null = null;
let testClient: AiClient | null = null;
/** Tests only: replace the SDK client (pass null to restore). */
export function setAiClientForTests(c: AiClient | null) { testClient = c; }
function getClient(): AiClient {
  if (testClient) return testClient;
  client ??= new Anthropic({ timeout: 30_000, maxRetries: 1 });
  return client;
}

export interface AiTool {
  def: Anthropic.Beta.Messages.BetaTool;
  run: (input: Record<string, unknown>) => Promise<string>;
}

export interface ChatTurn { role: 'user' | 'assistant'; text: string }

export class AiUnavailable extends Error {}

/**
 * Run one assistant turn: `history` (plain text turns) + the new user `text`, with tools the caller already
 * filtered by the enabled capabilities. Returns the final text and the names of tools that ran.
 */
export async function runAssistant(opts: { system: string; history: ChatTurn[]; text: string; tools: AiTool[]; maxSteps?: number }) {
  const messages: Anthropic.Beta.Messages.BetaMessageParam[] = [
    ...opts.history.map(t => ({ role: t.role, content: t.text }) as Anthropic.Beta.Messages.BetaMessageParam),
    { role: 'user', content: opts.text },
  ];
  const tools = opts.tools.map(t => t.def);
  const used: string[] = [];
  const c = getClient();
  for (let step = 0; step < (opts.maxSteps ?? 5); step++) {
    let res: Anthropic.Beta.Messages.BetaMessage;
    try {
      res = await c.beta.messages.create({
        model: aiModel(),
        max_tokens: 4096,
        system: opts.system,
        messages,
        ...(tools.length ? { tools } : {}),
        output_config: { effort: 'low' },
        betas: ['server-side-fallback-2026-07-01'],
        fallbacks: 'default',
      });
    } catch (e) {
      // Rate limits, outages, bad key, timeouts: the caller degrades to rule-based answers.
      if (e instanceof Anthropic.APIError) throw new AiUnavailable(`IA no disponible (${e.status ?? 'red'})`);
      throw new AiUnavailable('IA no disponible');
    }
    if (res.stop_reason === 'refusal') throw new AiUnavailable('IA rechazó la solicitud');
    const toolUses = res.content.filter((b): b is Anthropic.Beta.Messages.BetaToolUseBlock => b.type === 'tool_use');
    if (res.stop_reason !== 'tool_use' || !toolUses.length) {
      const text = res.content.filter((b): b is Anthropic.Beta.Messages.BetaTextBlock => b.type === 'text').map(b => b.text).join('\n').trim();
      return { text, used };
    }
    messages.push({ role: 'assistant', content: res.content as Anthropic.Beta.Messages.BetaContentBlockParam[] });
    const results: Anthropic.Beta.Messages.BetaToolResultBlockParam[] = [];
    for (const tu of toolUses) {
      const tool = opts.tools.find(t => t.def.name === tu.name);
      if (!tool) { results.push({ type: 'tool_result', tool_use_id: tu.id, content: 'Herramienta no disponible.', is_error: true }); continue; }
      try {
        used.push(tu.name);
        results.push({ type: 'tool_result', tool_use_id: tu.id, content: await tool.run((tu.input || {}) as Record<string, unknown>) });
      } catch {
        results.push({ type: 'tool_result', tool_use_id: tu.id, content: 'Error al ejecutar la acción.', is_error: true });
      }
    }
    messages.push({ role: 'user', content: results });
  }
  return { text: 'No pude completar la solicitud. Te comunico con el administrador.', used: [...used, 'limite_pasos'] };
}
