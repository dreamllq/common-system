import { FileService } from '@/services/api';
import { FileRepository, Plugin, type FileLoader } from 'ckeditor5';

class UploadAdapter {
  constructor(private readonly loader: FileLoader) {}

  async upload() {
    const file = await this.loader.file;
    const res = await FileService.uploadFile({ body: { file: file! } });
    this.loader.uploadTotal = 100;
    this.loader.uploaded = 100;
    return { default: res.data?.data.url };
  }

  abort() {}
}

export default class CustomUploadAdapterPlugin extends Plugin {
  static get pluginName() {
    return 'CustomUploadAdapter' as const;
  }

  static get requires() {
    return [FileRepository] as const;
  }

  init(): void {
    this.editor.plugins.get(FileRepository).createUploadAdapter = (loader: FileLoader) => new UploadAdapter(loader);
  }
}
