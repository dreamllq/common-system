import { beforeEach, describe, expect, it } from 'vitest';
import { computed, nextTick } from 'vue';
import { mount, flushPromises } from '@vue/test-utils';
import ExcelJS from 'exceljs';
import { ClientSideRowModelModule, ModuleRegistry, themeBalham } from 'ag-grid-community';
import ExcelTable from './excel-table.vue';

ModuleRegistry.registerModules([ClientSideRowModelModule]);

class ResizeObserverStub implements ResizeObserver {
  observe() {}
  unobserve() {}
  disconnect() {}
}

const createSheet = async () => {
  const workbook = new ExcelJS.Workbook();
  const sheet = workbook.addWorksheet('Sheet1');
  sheet.addRow(['name', 'amount']);
  sheet.addRow(['alpha', 12]);
  sheet.addRow(['beta', 7]);
  return sheet;
};

describe('ExcelTable', () => {
  beforeEach(() => {
    (globalThis as unknown as { ResizeObserver: unknown }).ResizeObserver = ResizeObserverStub;
  });

  it('renders the worksheet rows and columns in an ag grid', async () => {
    const sheet = await createSheet();
    const wrapper = mount(ExcelTable, {
      global: {
        provide: { currentSheet: computed(() => sheet) },
        stubs: { transition: false }
      },
      attachTo: document.body
    });
    await flushPromises();
    await nextTick();

    const grid = document.body.querySelector('.ag-root-wrapper');
    expect(grid).not.toBeNull();
    const headerTexts = Array.from(document.body.querySelectorAll('.ag-header-cell-text')).map(node => node.textContent?.trim());
    expect(headerTexts).toEqual(['', 'A', 'B']);
    const cellTexts = Array.from(document.body.querySelectorAll('.ag-cell')).map(node => node.textContent?.trim());
    expect(cellTexts).toEqual(expect.arrayContaining(['1', 'name', 'amount', '2', 'alpha', '12', 'beta', '7']));

    wrapper.unmount();
  });
});
