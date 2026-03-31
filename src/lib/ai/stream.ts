/**
 * Convert an OpenAI streaming response to a Web ReadableStream for SSE.
 */
export function createSSEStream(
  aiStream: AsyncIterable<OpenAI.Chat.Completions.ChatCompletionChunk>
): ReadableStream<Uint8Array> {
  const encoder = new TextEncoder();

  return new ReadableStream({
    async start(controller) {
      try {
        for await (const chunk of aiStream) {
          const content = chunk.choices[0]?.delta?.content;
          if (content) {
            const data = JSON.stringify({ token: content, done: false });
            controller.enqueue(encoder.encode(`data: ${data}\n\n`));
          }
        }
        // Send completion signal
        controller.enqueue(
          encoder.encode(`data: ${JSON.stringify({ token: "", done: true })}\n\n`)
        );
        controller.close();
      } catch (error) {
        const message =
          error instanceof Error ? error.message : "Stream error";
        controller.enqueue(
          encoder.encode(
            `data: ${JSON.stringify({ error: message, done: true })}\n\n`
          )
        );
        controller.close();
      }
    },
  });
}

import type OpenAI from "openai";
