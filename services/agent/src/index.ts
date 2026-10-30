export {
  type AssistantResult,
  AssistantUnavailableError,
  type Proposal,
  runAssistant,
  systemPrompt,
} from './assistant.js';
export {
  type AiModel,
  type ChatMessage,
  fakeModel,
  type ModelRequest,
  type ModelTurn,
  type ToolCall,
  type ToolSpec,
} from './model.js';
export { pageOutline } from './outline.js';
export { type AgentTool, createTools, propose, type ToolResult, type Workspace } from './tools.js';
export { anthropicMessages, anthropicModel, type MessagesClient } from './anthropicModel.js';
export { drawingSystemPrompt, lineDrawingPrompt } from './drawing/drawingPrompt.js';
export {
  type GeminiDrawingOptions,
  geminiContents,
  type GeminiStreamingClient,
  streamGeminiDrawingTurn,
} from './drawing/geminiDrawing.js';
export { LineReader } from './drawing/lineReader.js';
export { type GeminiClient, geminiMessages, geminiModel } from './geminiModel.js';
export {
  type ChangeDrawingInput,
  changeDrawingInput,
  type DrawingHead,
  drawingTools,
  type DrawPictureInput,
  drawPictureInput,
  type StrokeData,
} from './drawing/drawingTools.js';
export { StrokeScanner } from './drawing/strokeScanner.js';
export {
  type CanvasInfo,
  canvasText,
  type ChatTurn,
  type DrawEvent,
  drawingMessages,
  recentTurns,
  type DrawingTurnOptions,
  type StreamingClient,
  streamDrawingTurn,
} from './drawing/streamDrawing.js';
export {
  canvasOf,
  type ChatRequest,
  chatRequestSchema,
  drawingTexts,
  turnsFromMessages,
} from './drawing/turns.js';
export {
  afterFirstEvent,
  drawingResponse,
  type DrawingStreamOptions,
  drawingUIStream,
  type PageAnswer,
} from './drawing/uiStream.js';
export {
  type AssistantBackend,
  type AssistantSettings,
  assistantSettings,
  claudeAssistant,
  createAssistant,
  defaultModels,
  drawingProvider,
  type DrawTurnOptions,
} from './backend.js';
