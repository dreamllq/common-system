import { HttpStatus } from '@nestjs/common';
import { describe, it, expect } from 'vitest';
import { getData, handleRes, postJSON, replaceJSONCtlChars } from './util';

describe('weixin mini program util', () => {
  it('builds a json post request', () => {
    expect(postJSON({ code: 'c' })).toEqual({
      dataType: 'json',
      method: 'POST',
      data: JSON.stringify({ code: 'c' }),
      headers: {
        'Content-Type': 'application/json',
        'Accept': 'application/json'
      }
    });
  });

  it('builds a json get request', () => {
    expect(getData()).toEqual({ method: 'GET', headers: { 'Accept': 'application/json' } });
  });

  it('escapes control characters for json', () => {
    expect(replaceJSONCtlChars('a"b\\c\bd\fe\nf\rg\th')).toBe('a"b\\\\c\\bd\\fe\\nf\\rg\\th');
    expect(replaceJSONCtlChars('x\u0001y')).toBe('x\\u0001y');
    expect(replaceJSONCtlChars('中文 ok')).toBe('中文 ok');
  });

  it('escapes a backslash so the result stays valid json', () => {
    expect(replaceJSONCtlChars('a\\b')).toBe('a\\\\b');
  });

  it('passes a successful weixin response through', () => {
    expect(() => handleRes({ errcode: 0, errmsg: 'ok' })).not.toThrow();
  });

  it('turns a weixin error into a 400 with a prefixed code', () => {
    const error = (() => {
      try {
        handleRes({ errcode: 40001, errmsg: 'invalid credential' });
      } catch (e) {
        return e;
      }
    })();

    expect(error.getStatus()).toBe(HttpStatus.BAD_REQUEST);
    expect(error.getResponse()).toEqual({ message: 'invalid credential', code: '9140001' });
  });
});
