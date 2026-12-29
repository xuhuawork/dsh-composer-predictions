import { createRequire } from "node:module";
import { createTypertRemoteInfo } from "@deepseek-ai/dsh-typert-protocol/remote-info";

const hostRequire = createRequire(import.meta.resolve("@deepseek-ai/dsh-typert-protocol/remote-info"));
const { z } = hostRequire("zod");

let requestSchemaCache;
const requestSchema = () =>
  (requestSchemaCache ??= z.object({
    sessionId: z.string().min(1),
    forceRefresh: z.boolean().optional(),
    excludeLabels: z.array(z.string()).max(12).optional(),
    fallbackLanguage: z.enum(["zh", "en"]).optional(),
    language: z.enum(["zh", "en"]).optional(),
  }));

let requestStrictSchemaCache;
const requestStrictSchema = () =>
  (requestStrictSchemaCache ??= z.strictObject({
    sessionId: z.string().min(1),
    forceRefresh: z.boolean().optional(),
    excludeLabels: z.array(z.string()).max(12).optional(),
    fallbackLanguage: z.enum(["zh", "en"]).optional(),
    language: z.enum(["zh", "en"]).optional(),
  }));

let resultSchemaCache;
const resultSchema = () =>
  (resultSchemaCache ??= z.object({
    eligible: z.boolean(),
    turnSignature: z.string(),
    language: z.enum(["zh", "en"]),
    cached: z.boolean(),
    suggestions: z.array(
      z.object({
        intent: z.enum(["ask", "refine", "action", "verify"]),
        label: z.string(),
        prompt: z.string(),
      })
    ),
  }));

export const TYPERT_REMOTE = createTypertRemoteInfo(
  {
    package: "dsh-composer-predictions",
    methods: {
      "composerPredictions/generate": {
        service: "composerPredictions",
        description: "Generate up to four context-aware follow-up prompt drafts for a DeepSeek Harness session.",
        invocation: { kind: "direct" },
        parameters: [
          {
            name: "request",
            source: "json",
            codec: {
              mode: "strict",
              typeSymbol: "dsh-composer-predictions#GenerateRequest",
              create: requestSchema,
            },
            strictCodec: {
              mode: "strict",
              typeSymbol: "dsh-composer-predictions#GenerateRequest",
              create: requestStrictSchema,
            },
          },
        ],
        cancellation: { parameter: "signal" },
        result: {
          mode: "strict",
          typeSymbol: "dsh-composer-predictions#GenerateResult",
          create: resultSchema,
        },
      },
    },
  },
  z
);

export default TYPERT_REMOTE;
