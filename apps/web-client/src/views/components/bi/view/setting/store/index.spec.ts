import { defineComponent, h } from 'vue';
import { mount } from '@vue/test-utils';
import { beforeEach, describe, expect, it } from 'vitest';
import { GridLayoutItem } from '../type';
import { useProvideBiViewSettingStore } from './index';

type Store = NonNullable<ReturnType<typeof useProvideBiViewSettingStore>>;

let store: Store;

const mountStore = (): Store => {
  let store!: Store;
  const Host = defineComponent({
    setup() {
      store = useProvideBiViewSettingStore({ viewMateId: 'view-1', view: true })!;
      return () => h('div');
    }
  });
  mount(Host);
  return store;
};

const item = (uuid: string, x: number, y: number, w = 2, h = 1): GridLayoutItem => ({ uuid, x, y, w, h, dragging: false });

const mouse = (type: string, target: HTMLElement, x: number, y: number, button = 0) => {
  const event = new MouseEvent(type, { button, clientX: x, clientY: y, bubbles: true });
  Object.defineProperty(event, 'x', { value: x });
  Object.defineProperty(event, 'y', { value: y });
  target.dispatchEvent(event);
  if (type === 'mousedown') store.drag(event);
  if (type === 'mousemove') store.updateDraggingItem(event);
  if (type === 'mouseup') store.drop(event);
  return event;
};

const createHandle = (dataset: Record<string, string>) => {
  const gridItem = document.createElement('div');
  Object.entries(dataset).forEach(([name, value]) => gridItem.setAttribute(`data-${name}`, value));
  const handle = document.createElement('span');
  gridItem.appendChild(handle);
  document.body.appendChild(gridItem);
  return { gridItem, handle };
};

describe('bi view setting store', () => {
  beforeEach(() => {
    document.body.innerHTML = '';
    store = mountStore();
  });

  it('starts with an empty layout and default grid metrics', () => {
    expect(store.cols.value).toBe(12);
    expect(store.rowHeight.value).toBe(150);
    expect(store.layout.value).toEqual([]);
    expect(store.ready.value).toBe(false);
    expect(store.isView).toBe(true);
    expect(store.viewMateId).toBe('view-1');
    expect(store.toJson()).toEqual({ cols: 12, rowHeight: 150, layout: [] });
  });

  it('derives the column width from the container width and the column count', () => {
    store.containerWidth.value = 1200;
    expect(store.colWidth.value).toBe(100);

    store.cols.value = 24;
    expect(store.colWidth.value).toBe(50);
  });

  it('adds an item to the layout and resolves collisions', () => {
    store.addLayoutItem(item('a', 0, 0));
    store.addLayoutItem(item('b', 0, 0));

    expect(store.layout.value.map(({ uuid, x, y }) => ({ uuid, x, y }))).toEqual([
      { uuid: 'a', x: 0, y: 0 },
      { uuid: 'b', x: 2, y: 0 }
    ]);
  });

  describe('dragging', () => {
    let handle: HTMLElement;

    beforeEach(() => {
      store.containerWidth.value = 1200;
      store.addLayoutItem(item('a', 0, 0));
      handle = createHandle({ biz: 'grid', type: 'layout-item', id: 'a' }).handle;
    });

    it('starts dragging an item that is hit with the left mouse button', () => {
      mouse('mousedown', handle, 100, 100);

      expect(store.dragOptions.value).toMatchObject({ type: 'layout-item', id: 'a', x: 100, y: 100, dragging: true });
      expect(store.dragOptions.value.style).toMatchObject({
        transform: 'translateY(0px) translateX(0px)',
        width: '200px',
        height: '150px'
      });
    });

    it('ignores other mouse buttons', () => {
      mouse('mousedown', handle, 100, 100, 2);

      expect(store.dragOptions.value.dragging).toBeFalsy();
    });

    it('ignores elements that are not layout items', () => {
      mouse('mousedown', createHandle({ biz: 'toolbar' }).handle, 100, 100);

      expect(store.dragOptions.value.dragging).toBeFalsy();
    });

    it('ignores a drag on an element whose id is not part of the layout', () => {
      mouse('mousedown', createHandle({ biz: 'grid', type: 'layout-item', id: 'missing' }).handle, 100, 100);

      expect(store.dragOptions.value.dragging).toBeFalsy();
      expect(store.layout.value[0].dragging).toBe(false);
    });

    it('moves the dragged item by the mouse offset while snapping to the grid', () => {
      mouse('mousedown', handle, 100, 100);
      mouse('mousemove', handle, 350, 460);

      expect(store.layout.value[0]).toMatchObject({ uuid: 'a', x: 2, y: 2, dragging: true });
      expect(store.dragOptions.value.style?.transform).toBe('translateY(360px) translateX(250px) ');
    });

    it('does not move past the left and top edges of the grid', () => {
      mouse('mousedown', handle, 100, 100);
      mouse('mousemove', handle, -500, -500);

      expect(store.layout.value[0]).toMatchObject({ x: 0, y: 0 });
      expect(store.dragOptions.value.style?.transform).toBe('translateY(0px) translateX(0px) ');
    });

    it('ends the drag on drop and keeps the new position', () => {
      mouse('mousedown', handle, 100, 100);
      mouse('mousemove', handle, 350, 460);
      mouse('mouseup', handle, 350, 460);

      expect(store.layout.value[0]).toMatchObject({ uuid: 'a', x: 2, y: 2, dragging: false });
      expect(store.dragOptions.value).toMatchObject({ dragging: false, type: undefined, id: undefined, style: undefined });
    });

    it('ignores mouse movement when nothing is being dragged', () => {
      mouse('mousemove', handle, 350, 460);

      expect(store.layout.value[0]).toMatchObject({ uuid: 'a', x: 0, y: 0 });
    });
  });
});
