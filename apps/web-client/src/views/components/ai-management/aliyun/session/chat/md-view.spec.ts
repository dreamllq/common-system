import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Mock } from 'vitest';
import { mount } from '@vue/test-utils';
import { marked } from 'marked';

vi.mock('dompurify', () => ({ default: { sanitize: vi.fn((html: string) => html) } }));

import DOMPurify from 'dompurify';
import MdView from './md-view.vue';

const sanitize = DOMPurify.sanitize as unknown as Mock;

describe('marked output rendered by MdView', () => {
  it('turns chat markdown into html', () => {
    expect(marked.parse('# Title\n\n**bold** and `code`\n\n- one\n- two')).toBe(
      '<h1>Title</h1>\n<p><strong>bold</strong> and <code>code</code></p>\n<ul>\n<li>one</li>\n<li>two</li>\n</ul>\n'
    );
    expect(marked.parse('| a | b |\n| - | - |\n| 1 | 2 |\n\n```js\nconst a = 1;\n```\n\n[link](https://a.test)')).toBe(
      '<table>\n<thead>\n<tr>\n<th>a</th>\n<th>b</th>\n</tr>\n</thead>\n<tbody><tr>\n<td>1</td>\n<td>2</td>\n</tr>\n</tbody></table>\n<pre><code class="language-js">const a = 1;\n</code></pre>\n<p><a href="https://a.test">link</a></p>\n'
    );
  });
});

describe('MdView', () => {
  beforeEach(() => {
    sanitize.mockClear();
    sanitize.mockImplementation((html: string) => html);
  });

  it('renders the sanitized html of the parsed markdown', () => {
    const md = '# Title\n\n- one\n\n**bold**';
    const wrapper = mount(MdView, { props: { md } });

    expect(sanitize).toHaveBeenCalledWith(marked.parse(md));
    expect(wrapper.text()).toBe('Title\n\none\n\nbold');
    expect(wrapper.element.querySelector('h1')).not.toBeNull();
    expect(wrapper.element.querySelector('li')).not.toBeNull();
  });

  it('renders what the sanitizer returns rather than what the parser produced', () => {
    sanitize.mockReturnValueOnce('<p>cleaned</p>');
    const wrapper = mount(MdView, { props: { md: '<script>alert(1)</script>' } });

    expect(sanitize).toHaveBeenCalledWith('<script>alert(1)</script>');
    expect(wrapper.text()).toBe('cleaned');
    expect(wrapper.element.querySelector('script')).toBeNull();
  });

  it('parses an empty value when no markdown is given', () => {
    const wrapper = mount(MdView);

    expect(sanitize).toHaveBeenCalledWith('');
    expect(wrapper.text()).toBe('');
  });

  it('follows updates of the markdown prop', async () => {
    const wrapper = mount(MdView, { props: { md: 'first' } });

    await wrapper.setProps({ md: '## second' });

    expect(sanitize).toHaveBeenLastCalledWith('<h2>second</h2>\n');
    expect(wrapper.text()).toBe('second');
    expect(wrapper.element.querySelector('h2')).not.toBeNull();
  });
});
