export interface MenuItemConfig {
  key: string;
  label: string;
  icon?: string | null;
  permission?: string;
  subPages?: string[];
  children?: MenuItemConfig[] | null;
}
