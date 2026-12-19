import { BadRequestException } from '@nestjs/common';

export function assertExportUrlAllowed(rawUrl: string): URL {
  let url: URL;
  try {
    url = new URL(rawUrl);
  } catch (e) {
    throw new BadRequestException({ message: '导出地址不合法' });
  }

  if (url.protocol !== 'http:' && url.protocol !== 'https:') {
    throw new BadRequestException({ message: '导出地址协议不支持' });
  }

  const configured = process.env.LWS_EXPORT_ALLOWED_HOSTS
    || `${process.env.LWS_PROTOCOL || 'http'}://${process.env.LWS_HOST || '127.0.0.1'}`;
  const allowedHosts = configured
    .split(',')
    .map(entry => entry.trim())
    .filter(Boolean)
    .map(entry => {
      try {
        return new URL(entry.includes('://') ? entry : `https://${entry}`).host;
      } catch (e) {
        return entry;
      }
    });

  if (!allowedHosts.includes(url.host)) {
    throw new BadRequestException({ message: '导出地址不在允许的主机列表内' });
  }

  return url;
}
