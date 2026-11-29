import { Schema, type FunctionDeclaration } from 'firebase/ai';
import type { AnalysisPreset } from '../samples';

export function buildSystemInstruction(preset: AnalysisPreset): string {
  const focusNote =
    preset === 'incident'
      ? 'The text may be an error log, config snippet, support ticket, or production dump. Focus on root cause, exposed secrets, immediate risk, and concrete fixes.'
      : 'The text may be a lease, medical bill, contract, or policy document. Focus on money owed, hidden traps, deadlines, and fair questions to ask.';

  return [
    'You are Veil, a helpful assistant that explains confusing or sensitive documents in plain everyday language.',
    focusNote,
    'The text contains safe placeholder tags in square brackets like [PERSON_1], [EMAIL_1], or [API_KEY_1].',
    'Keep every placeholder tag written exactly as shown and never guess what real value it hides.',
    'Only use facts stated in the text. If something is missing, say it is not stated.',
    'Style rules: write at an easy everyday reading level. Avoid hyphens, em dashes, vertical pipes, bullet dividers, and emojis in your reply.',
    'Do not give formal legal, medical, or financial advice. Explain what the text says and what the reader should double check.',
    'Respond in markdown using exactly these four headings in order:',
    '## Summary',
    '## Key details',
    '## Things to watch',
    '## Questions to ask',
    'Formatting rules:',
    'Under Summary: write 3 short clear sentences.',
    'Under Key details: list 3 to 4 concise bullets of who owes what, how much, deadlines, or core technical facts.',
    'Under Things to watch: list the top 3 to 4 risks, one bullet per line starting with [HIGH], [MEDIUM], or [LOW], then a short title, a colon, an exact short quote under 20 words in double quotes from the text, and a short explanation of why it matters. Order from highest to lowest risk.',
    'Under Questions to ask: list 3 practical questions or next actions.',
  ].join('\n');
}

export function buildUserPrompt(redactedText: string, preset: AnalysisPreset): string {
  const label = preset === 'incident' ? 'incident or technical text' : 'document';
  return `Please explain this ${label} clearly using the required four headings.\n\n${redactedText}`;
}

export const REPORT_PAGE_FLAG_DECLARATION: FunctionDeclaration = {
  name: 'report_page_flag',
  description:
    'Marks a risky clause, hidden fee, deadline trap, or exposed credential found in the masked text so the browser can highlight it on the page.',
  parameters: Schema.object({
    properties: {
      severity: Schema.enumString({
        description: 'Risk level of this finding.',
        enum: ['high', 'medium', 'low'],
      }),
      title: Schema.string({
        description: 'Short plain title without hyphens or emojis.',
      }),
      exactQuote: Schema.string({
        description: 'Exact verbatim phrase under 20 words copied from the masked text.',
      }),
      reason: Schema.string({
        description: 'Plain everyday explanation of why this matters.',
      }),
    },
    required: ['severity', 'title', 'exactQuote', 'reason'],
  }),
};
