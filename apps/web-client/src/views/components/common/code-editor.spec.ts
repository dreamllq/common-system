import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Mock } from 'vitest';
import { nextTick } from 'vue';
import { mount, flushPromises } from '@vue/test-utils';

const workers = vi.hoisted(() => ({
  json: vi.fn(function () { return { worker: 'json' }; }),
  css: vi.fn(function () { return { worker: 'css' }; }),
  html: vi.fn(function () { return { worker: 'html' }; }),
  typescript: vi.fn(function () { return { worker: 'typescript' }; }),
  editor: vi.fn(function () { return { worker: 'editor' }; })
}));

vi.mock('monaco-editor', () => ({
  editor: { addEditorAction: vi.fn(), create: vi.fn() },
  KeyCode: { KeyS: 49 },
  KeyMod: { CtrlCmd: 2048 }
}));
vi.mock('monaco-editor/language/json/json.worker?worker', () => ({ default: workers.json }));
vi.mock('monaco-editor/language/css/css.worker?worker', () => ({ default: workers.css }));
vi.mock('monaco-editor/language/html/html.worker?worker', () => ({ default: workers.html }));
vi.mock('monaco-editor/language/typescript/ts.worker?worker', () => ({ default: workers.typescript }));
vi.mock('monaco-editor/editor/editor.worker?worker', () => ({ default: workers.editor }));

import CodeEditor from './code-editor.vue';
import { editor } from 'monaco-editor';

const create = editor.create as unknown as Mock;
const addEditorAction = editor.addEditorAction as unknown as Mock;

describe('CodeEditor', () => {
  const codeEditor = { getValue: vi.fn(() => '{"a":1}') };

  beforeEach(() => {
    create.mockReset().mockReturnValue(codeEditor);
    addEditorAction.mockReset();
  });

  const mountEditor = async (props: Record<string, unknown> = {}) => {
    const wrapper = mount(CodeEditor, { props, attachTo: document.body });
    await flushPromises();
    await nextTick();
    return wrapper;
  };

  it('creates a json editor with the given value inside its own element', async () => {
    const wrapper = await mountEditor({ defaultValue: '{"a":1}' });

    const [container, options] = create.mock.calls[0];
    expect(container).toBe(wrapper.element);
    expect(options).toEqual({ value: '{"a":1}', language: 'json', automaticLayout: true, theme: 'vs-dark', readOnly: false });
    wrapper.unmount();
  });

  it('passes the language and the read only flag through', async () => {
    const wrapper = await mountEditor({ language: 'html', readOnly: true, defaultValue: '<p>x</p>' });

    expect(create.mock.calls[0][1]).toMatchObject({ language: 'html', readOnly: true, value: '<p>x</p>' });
    wrapper.unmount();
  });

  it('saves the current value on ctrl/cmd + s', async () => {
    const wrapper = await mountEditor();

    expect(addEditorAction).toHaveBeenCalledTimes(1);
    const action = addEditorAction.mock.calls[0][0];
    expect(action.id).toBe('a');
    expect(action.keybindings).toEqual([2048 | 49]);

    action.run();
    await nextTick();

    expect(wrapper.emitted('save')).toEqual([[ '{"a":1}' ]]);
    wrapper.unmount();
  });

  it('exposes the current value', async () => {
    const wrapper = await mountEditor();

    expect((wrapper.vm as unknown as { getValue: () => string }).getValue()).toBe('{"a":1}');
    wrapper.unmount();
  });

  it('routes every language to its web worker', async () => {
    await mountEditor().then(wrapper => wrapper.unmount());

    const getWorker = window.MonacoEnvironment!.getWorker!;
    const workerOf = (label: string) => (getWorker('moduleId', label) as unknown as { worker: string }).worker;

    expect(workerOf('json')).toBe('json');
    expect(workerOf('css')).toBe('css');
    expect(workerOf('scss')).toBe('css');
    expect(workerOf('less')).toBe('css');
    expect(workerOf('html')).toBe('html');
    expect(workerOf('handlebars')).toBe('html');
    expect(workerOf('razor')).toBe('html');
    expect(workerOf('typescript')).toBe('typescript');
    expect(workerOf('javascript')).toBe('typescript');
    expect(workerOf('markdown')).toBe('editor');
  });
});
