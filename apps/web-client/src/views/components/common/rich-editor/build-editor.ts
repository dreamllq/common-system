import {
  BlockQuote,
  Bold,
  CKFinder,
  ClassicEditor as ClassicEditorBase,
  Essentials,
  Heading,
  Image,
  ImageCaption,
  ImageResize,
  ImageStyle,
  ImageToolbar,
  ImageUploadEditing,
  ImageUploadUI,
  Indent,
  Italic,
  Link,
  List,
  MediaEmbed,
  Paragraph,
  PasteFromOffice,
  PictureEditing,
  Table,
  TableToolbar,
  TextTransformation,
  type EditorConfig,
  Base64UploadAdapter
} from 'ckeditor5';
import CustomUploadAdapterPlugin from './upload-adapter';

export default class ClassicEditor extends ClassicEditorBase {
	public static override builtinPlugins = [
	  Essentials,
	  Base64UploadAdapter,
	  CustomUploadAdapterPlugin,
	  Bold,
	  Italic,
	  BlockQuote,
	  CKFinder,
	  Heading,
	  Image,
	  ImageCaption,
	  ImageStyle,
	  ImageToolbar,
	  ImageUploadEditing,
	  ImageUploadUI,
	  ImageResize,
	  Indent,
	  Link,
	  List,
	  MediaEmbed,
	  Paragraph,
	  PasteFromOffice,
	  PictureEditing,
	  Table,
	  TableToolbar,
	  TextTransformation
	];

	public static override defaultConfig: EditorConfig = {
	  licenseKey: 'GPL',
	  toolbar: {
	    items: [
	      'heading',
	      '|',
	      'bold',
	      'italic',
	      'link',
	      'bulletedList',
	      'numberedList',
	      '|',
	      'outdent',
	      'indent',
	      '|',
	      'uploadImage',
	      'blockQuote',
	      'insertTable',
	      'undo',
	      'redo'
	    ]
	  },
	  image: {
	    toolbar: [
	      'imageStyle:inline',
	      'imageStyle:block',
	      'imageStyle:alignLeft',
	      'imageStyle:alignRight',
	      '|',
	      'toggleImageCaption',
	      'imageTextAlternative'
	    ]
	  },
	  table: {
	    contentToolbar: [
	      'tableColumn',
	      'tableRow',
	      'mergeTableCells'
	    ]
	  }
	};
}
