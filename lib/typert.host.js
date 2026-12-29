import { createRequire } from "node:module";
import { createTypertRemoteInfo } from "@deepseek-ai/dsh-typert-protocol/remote-info";

// Resolve the host runtime's exact zod instance cleanly (works both inside and outside app.asar)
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

const REQUEST_JSON_SCHEMA = {
  type: "object",
  properties: {
    sessionId: { type: "string" },
    forceRefresh: { type: "boolean" },
    excludeLabels: { type: "array", items: { type: "string" } },
    fallbackLanguage: { type: "string", enum: ["zh", "en"] },
    language: { type: "string", enum: ["zh", "en"] },
  },
  required: ["sessionId"],
};

const RESULT_JSON_SCHEMA = {
  type: "object",
  properties: {
    eligible: { type: "boolean" },
    turnSignature: { type: "string" },
    language: { type: "string", enum: ["zh", "en"] },
    cached: { type: "boolean" },
    suggestions: {
      type: "array",
      items: {
        type: "object",
        properties: {
          intent: { type: "string", enum: ["ask", "refine", "action", "verify"] },
          label: { type: "string" },
          prompt: { type: "string" },
        },
        required: ["intent", "label", "prompt"],
      },
    },
  },
  required: ["eligible", "turnSignature", "language", "cached", "suggestions"],
};

const $remote = createTypertRemoteInfo(
  {
    package: "dsh-composer-predictions",
    methods: {
      "composerPredictions/generate": {
        service: "composerPredictions",
        description: "Generate up to four context-aware follow-up prompt drafts for a DeepSeek Harness session without mutating session history.",
        invocation: { kind: "direct" },
        parameters: [
          {
            name: "request",
            description: "Session ID and optional refresh controls.",
            source: "json",
            codec: {
              mode: "strict",
              typeSymbol: "dsh-composer-predictions#GenerateRequest",
              create: requestSchema,
              jsonSchema: { ...REQUEST_JSON_SCHEMA, additionalProperties: true },
            },
            strictCodec: {
              mode: "strict",
              typeSymbol: "dsh-composer-predictions#GenerateRequest",
              create: requestStrictSchema,
              jsonSchema: { ...REQUEST_JSON_SCHEMA, additionalProperties: false },
            },
          },
        ],
        cancellation: { parameter: "signal" },
        result: {
          mode: "strict",
          typeSymbol: "dsh-composer-predictions#GenerateResult",
          create: resultSchema,
          description: "Validated short intent labels and complete editable follow-up drafts.",
          jsonSchema: { ...RESULT_JSON_SCHEMA, additionalProperties: true },
        },
      },
    },
  },
  z
);

export const TYPERT = {
  package: "dsh-composer-predictions",
  face: "host",
  schemas: [],
  get invocations() {
    return $remote.descriptors;
  },
  model: {
    services: [
      {
        description: "Context-aware next-step prompt suggestions for DeepSeek Harness Desktop/Web.",
        summary: "Stateless sidecar follow-up prompt predictor with zero session history mutation.",
        tags: [],
        key: "composerPredictions",
        exportName: "default",
        members: [
          {
            kind: "method",
            name: "generate",
            signature: "@Remote async generate(request: GenerateRequest, signal: AbortSignal): Promise<GenerateResult>",
            summary: "Generate up to four intent-based follow-up prompt drafts for a session.",
          },
        ],
        types: [],
      },
    ],
    events: [],
    objects: [],
  },
};

export default TYPERT;
