// @ts-check

/** @typedef {import('../../../extensions/index.js').View} View */
/** @param {import('../../../extensions/index.js').ExtensionContext} hangar */
export async function activate(hangar) {
  /** @type {View | undefined} */
  let dashboard
  const loading = { type: 'text', text: 'Reading the board…', tone: 'muted' }
  const panel = await hangar.window.createView('overview', 'Pulse', 'inspector', loading, click)

  /** @param {import('../../../extensions/index.js').UiEvent} event */
  async function click({ handler }) {
    if (handler === 1) await hangar.commands.executeNative('board.open')
    if (handler === 2) await refresh()
    if (handler === 3) await toggleDashboard()
  }

  // Keep the person's panes in place. Replace their view only on request.
  let toggling = false
  async function toggleDashboard() {
    if (toggling) return
    toggling = true
    try {
      if (dashboard) {
        const previous = dashboard
        dashboard = undefined
        await previous.dispose()
      } else {
        dashboard = await hangar.window.replaceView('dashboard', 'panes.canvas', loading, click)
      }
      await refresh()
    } finally { toggling = false }
  }

  let revision = 0
  async function refresh() {
    const current = ++revision
    const { tasks } = await hangar.board.get()
    if (revision !== current) return
    const active = tasks.filter(task => task.column === 'doing')
    const todo = tasks.filter(task => task.column === 'todo')
    const root = {
      type: 'column', spacing: 12, padding: 12,
      children: [
        { type: 'header', title: 'Workspace Pulse', actions: [
          { type: 'button', kind: 'ghost', label: 'Refresh', onPress: 2 }
        ] },
        { type: 'row', spacing: 8, children: [
          { type: 'chip', label: active.length + ' in progress', tone: 'accent' },
          { type: 'chip', label: todo.length + ' to do' }
        ] },
        { type: 'text', text: active.length ? 'In progress' : 'Next up', weight: 'semibold' },
        ...(active.length ? active : todo).slice(0, 5).map(task => ({
          type: 'text', text: task.title + (task.assignee ? ' · ' + task.assignee : '')
        })),
        ...(!active.length && !todo.length ? [{ type: 'text', text: 'No open tasks' }] : []),
        { type: 'button', label: 'Open board', kind: 'primary', onPress: 1 },
        { type: 'button', label: dashboard ? 'Back to panes' : 'Use as dashboard', onPress: 3 }
      ]
    }
    await Promise.all([panel.update(root), dashboard?.update(root)])
  }
  hangar.on('board.changed', refresh)
  await hangar.commands.register('show', 'Pulse · Show active tasks', () => panel.show(),
    { shortcut: 'secondary-alt-p' })
  await hangar.commands.register('toggle', 'Pulse · Toggle dashboard', toggleDashboard)
  await hangar.mcp.registerTool('pulse_summary', {
    description: 'Count in-progress and pending tasks in this project.'
  }, async () => {
    const { tasks } = await hangar.board.get()
    return {
      doing: tasks.filter(task => task.column === 'doing').length,
      todo: tasks.filter(task => task.column === 'todo').length
    }
  })
  await refresh()
}
