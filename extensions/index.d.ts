/** API 1. Hangar supplies this object when it calls activate in a Node extension. */
export type Json = null | boolean | number | string | Json[] | { [key: string]: Json }
export type Params = Record<string, Json>
export type Disposable = { dispose(): void | Promise<void> }
export type ViewSlot = 'navigator' | 'inspector' | 'bottomDock' | 'statusBarLeading'
  | 'statusBarTrailing' | 'titleBarLeading' | 'titleBarTrailing' | 'overlay'

/** Same camelCase widget tree as hangar-kit-ui Element, with numeric handler IDs. */
export interface Widget {
  type: string
  children?: Widget[]
  onPress?: number
  [property: string]: unknown
}
export interface UiEvent {
  view: number
  handler: number
  value?: { text?: string, bool?: boolean, index?: number, number?: number, [key: string]: unknown }
}
export interface View extends Disposable {
  update(root: Widget): Promise<void>
  /** Reveal a navigator, inspector or bottom dock tab. */
  show(): Promise<void>
}
/** What an agent reports. The kinds and their fields are in the reference. */
export type AgentEvent = {
  kind: 'hello' | 'session' | 'turn' | 'tool' | 'permission' | 'edit' | 'usage' | 'settings'
    | 'ask' | 'retry' | 'limit' | 'dropped' | 'end'
  [field: string]: Json
}
export interface Events {
  'workspace.changed': { active: string | null }
  'theme.changed': string
  'locale.changed': string
  'board.changed': null
  'memory.changed': null
  'kits.changed': null
  'agent.event': { pane: string, event: AgentEvent }
  'delivery.changed': { running: number, ended: string | null }
  /** Number of missed events. Read the current snapshot again. */
  'events.lost': number
}
export interface Command {
  id: string
  title: string
  native: boolean
  replaces?: string | null
}
export interface CommandOptions {
  /** Native command ID to replace in this workspace. */
  replaces?: string
  /** One keystroke, such as secondary-alt-r. secondary is Command on macOS and Ctrl elsewhere. */
  shortcut?: string
}
export type Column = 'todo' | 'doing' | 'review' | 'done'
export type TaskInput = {
  title: string
  description?: string
  /** todo when absent. */
  column?: Column
  labels?: string[]
  /** Higher is more urgent. 1 when absent. */
  priority?: number
  /** IDs of the tasks this one waits for. */
  depends_on?: string[]
  /** Paths and globs this task's worker may change. */
  owns?: string[]
}
/** Dates are milliseconds since the epoch. */
export interface Task {
  id: string
  title: string
  description: string
  column: Column
  priority: number
  assignee: string | null
  labels: string[]
  comments: { id: string, author: string, text: string, created_at: number }[]
  depends_on: string[]
  created_at: number
  updated_at: number
  order: number
  /** When the task last entered doing. Absent in the other columns. */
  doing_since?: number
  owns?: string[]
  /** How many workers were started on it. */
  attempts?: number
  /** What its agent last reported, percent from 0 to 100. */
  progress?: { percent: number, note: string, at: number, by?: string }
  /** What it waits for outside the board. */
  blocked?: { reason: string, by: string, since: number, recheck?: string, human_only: boolean }
  model?: string
  effort?: string
  account?: string
}
export type TaskPatch = Partial<TaskInput> & {
  assignee?: string
  /** true takes the assignee off. */
  release?: boolean
  order?: number
}
export type MemoryInput = {
  title: string
  content: string
  tags?: string[]
  /** workspace when absent. */
  scope?: 'workspace' | 'global'
}
export interface MemoryEntry {
  id: string
  title: string
  content: string
  tags: string[]
  scope: 'workspace' | 'global'
  /** The folder of the project it was written from. */
  workspace: string
  /** Who wrote it. A kit writes under its ID. */
  agent: string
  created_at: number
  updated_at: number
}
export type AgentName = 'claude' | 'codex' | 'opencode' | 'antigravity' | 'shell'
export interface Pane {
  id: string
  name: string
  cwd: string
  agent: AgentName
  /** Its process is alive. */
  running: boolean
  /** What its agent does. null for a shell, or when Hangar cannot tell. */
  activity: 'working' | 'waiting' | 'yours' | 'idle' | null
}
export type PaneOptions = {
  /** Unique across Hangar. The next free name when absent. */
  name?: string
  agent?: AgentName
  /** Absolute, or relative to the project. */
  cwd?: string
  /** The first message of an agent's pane. */
  prompt?: string
  /** The name of a pane to open it next to. */
  near?: string
  focus?: boolean
}
export type SendOptions = {
  /** A shell's pane: false types the text without Enter. */
  submit?: boolean
  /** Keys to press, such as enter, escape, up or ctrl+c. */
  keys?: string[]
}
export type McpToolDefinition = {
  description: string
  inputSchema?: Params & { type: 'object', properties?: Params, required?: string[] }
}
export type McpCaller = { name: string, pane: string }
export type McpNext = (args?: Params) => Promise<Json>
export interface McpTools {
  /** Effective Hangar server catalog in this project. Names have no server prefix. */
  listTools(): Promise<Array<Required<McpToolDefinition> & { name: string }>>
  registerTool(name: string, definition: McpToolDefinition,
    handler: (args: Params, caller: McpCaller) => Json | Promise<Json>): Promise<Disposable>
  /** Omit the handler to patch metadata only. Call next once to wrap the native implementation. */
  modifyTool(name: string, patch: Partial<McpToolDefinition>,
    handler?: (args: Params, next: McpNext, caller: McpCaller) => Json | Promise<Json>): Promise<Disposable>
  hideTool(name: string): Promise<Disposable>
}
/**
 * Export activate(context) by name or as a method on the default export.
 * Optional deactivate() is for local cleanup only. Once shutdown starts,
 * host requests reject with "Extension is stopping".
 */
export interface ExtensionContext {
  readonly mcp: McpTools
  readonly api: 1
  readonly id: string
  readonly version: string
  readonly extensionPath: string
  readonly subscriptions: Set<Disposable>
  on(event: `extension.${string}`, listener: (event: Json) => void | Promise<void>): Disposable
  publish(name: string, data?: Json): Promise<void>
  actions: {
    list(): Promise<string[]>
    describe(name: string): Promise<{ schema: Json, definitions: Params, documentation: string | null }>
    dispatch(name: string, data?: Params): Promise<void>
  }
  on<E extends keyof Events>(name: E, listener: (event: Events[E]) => void | Promise<void>): Disposable
  request<T = Json>(method: string, params?: Params): Promise<T>
  control<T = Json>(operation: string, args?: Params): Promise<T>
  workspace: {
    readonly id: string
    readonly cwd: string
    get(): Promise<Params & { name: string, id: string, cwd: string }>
  }
  settings: {
    get(): Promise<Params>
    update(patch: Params): Promise<void>
  }
  commands: {
    list(): Promise<Command[]>
    register(id: string, title: string, handler: (args: Json) => Json | void | Promise<Json | void>,
      options?: CommandOptions): Promise<Disposable>
    execute<T = Json>(id: string, args?: Json): Promise<T>
    executeNative(id: string): Promise<void>
  }
  window: {
    notify(message: string): Promise<void>
    listNativeViews(): Promise<{ id: string, title: string, slot: Exclude<ViewSlot, 'overlay'> | 'canvas' }[]>
    /** Replace a native view in its existing location until disposal. */
    replaceView(id: string, target: string, root: Widget,
      listener?: (event: UiEvent) => void | Promise<void>): Promise<View>
    createView(id: string, title: string, slot: ViewSlot, root: Widget,
      listener?: (event: UiEvent) => void | Promise<void>): Promise<View>
  }
  panes: {
    list(): Promise<{ panes: Pane[], workspace: { name: string, cwd: string, open: boolean } }>
    create(options?: PaneOptions): Promise<{ workspace: string, pane: Pick<Pane, 'id' | 'name' | 'agent' | 'cwd'> }>
    /** The last lines of its terminal: 60 when absent, 1000 at most. */
    read(pane: string, options?: { lines?: number }): Promise<{ pane: string, lines: number, text: string }>
    /** Types into a shell, or gives an agent a message. */
    send(pane: string, text?: string, options?: SendOptions): Promise<{ pane: string, sent?: boolean, queued?: boolean, delivery?: string }>
    close(pane: string): Promise<{ closed: string, workspace: string }>
  }
  board: {
    get(): Promise<{ tasks: Task[] }>
    create(task: TaskInput): Promise<Task>
    update(id: string, patch: TaskPatch): Promise<Task>
    comment(id: string, text: string): Promise<Task>
    delete(id: string): Promise<void>
  }
  memory: {
    list(): Promise<MemoryEntry[]>
    write(entry: MemoryInput): Promise<MemoryEntry>
    update(id: string, patch: Partial<MemoryInput>): Promise<MemoryEntry>
    delete(id: string): Promise<void>
  }
}
