/**
 * Gemini model configuration (verified against Google deprecations as of 2026-10).
 * https://ai.google.dev/gemini-api/docs/deprecations
 */
/**
 * Return the configured Gemini chat model name.
 * @returns {string}
 */
function getChatModelName() {
  return process.env.GEMINI_CHAT_MODEL || process.env.GEMINI_MODEL || 'gemini-3.6-flash';
}
/**
 * Return the configured Gemini writing-assistant model name.
 * @returns {string}
 */
function getWritingModelName() {
  return process.env.GEMINI_WRITING_MODEL || getChatModelName();
}
/**
 * Return the configured Gemini embedding model name.
 * @returns {string}
 */
function getEmbeddingModelName() {
  return process.env.GEMINI_EMBEDDING_MODEL || 'gemini-embedding-001';
}
/**
 * Return the configured embedding vector dimensionality (default 768).
 * @returns {number}
 */
function getEmbeddingDims() {
  return Number(process.env.EMBEDDING_DIMS || process.env.GEMINI_EMBEDDING_DIMS || 768);
}
/**
 * Return the resolved Gemini chat, writing, and embedding model configuration.
 * @returns {{ chatModel: string, writingModel: string, embeddingModel: string, embeddingDims: number }}
 */
function getModelConfig() {
  return {
    chatModel: getChatModelName(),
    writingModel: getWritingModelName(),
    embeddingModel: getEmbeddingModelName(),
    embeddingDims: getEmbeddingDims(),
  };
}
module.exports = {
  getChatModelName,
  getWritingModelName,
  getEmbeddingModelName,
  getEmbeddingDims,
  getModelConfig,
};
