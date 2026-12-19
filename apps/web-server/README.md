# server

免费redis/mysql

https://factory.methodot.com/

dev环境启动前复制 .env.default => .env.test
生产环境启动前复制 .env.default => .env

## 项目运行

### 初始化

#### 数据库初始化数据
```
npm run build && npm run typeorm:run
```

### 开发运行
```
npm run start:dev
```

### docker 启动

```
docker run --name ss -p 3001:3000 --link mysql:mysql --link redis:redis  -d --restart=always:10 web-server:latest
```

## 微信开放平台

### 公众号

- appID / appsecret 不写入仓库，通过环境变量或后台「微信运营 - 管理中心」配置。
- 测试号网址： https://mp.weixin.qq.com/debug/cgi-bin/sandboxinfo?action=showinfo&t=sandbox/index


### 小程序

## sms

### te

## ai

### 百度

#### 千帆大模型平台
https://console.bce.baidu.com/qianfan/overview

##### 在线代码示例
https://console.bce.baidu.com/tools/?_=1692863460488#/api?product=QIANFAN&project=%E5%8D%83%E5%B8%86%E5%A4%A7%E6%A8%A1%E5%9E%8B%E5%B9%B3%E5%8F%B0&parent=%E9%89%B4%E6%9D%83%E8%AE%A4%E8%AF%81%E6%9C%BA%E5%88%B6&api=oauth/2.0/token&method=post


### 阿里

## 信息

- 省市区数据：https://github.com/xiangyuecn/AreaCity-JsSpider-StatsGov
- chatgpt：https://github.com/Chanzhaoyu/chatgpt-web
