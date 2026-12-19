import { beforeEach, describe, expect, it } from 'vitest';
import dom from './dom';

describe('layout dom helpers', () => {
  let grand: HTMLElement;
  let parent: HTMLElement;
  let child: HTMLElement;

  beforeEach(() => {
    grand = document.createElement('section');
    parent = document.createElement('div');
    child = document.createElement('span');
    grand.appendChild(parent);
    parent.appendChild(child);
  });

  it('lists the chain of ancestors from the closest one', () => {
    expect(dom.getParents(child)).toEqual([parent, grand]);
  });

  it('includes the element itself at the front of the path', () => {
    expect(dom.getPath(child)).toEqual([child, parent, grand]);
  });

  it('returns only the element for a root level element', () => {
    expect(dom.getPath(grand)).toEqual([grand]);
    expect(dom.getParents(grand)).toEqual([]);
  });

  it('returns only the element itself for an element that was never attached', () => {
    const detached = document.createElement('p');

    expect(dom.getPath(detached)).toEqual([detached]);
    expect(dom.getParents(detached)).toEqual([]);
  });
});
