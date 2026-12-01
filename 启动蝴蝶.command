#!/bin/bash
# 双击启动「蝴蝶」：在本机开启网页服务并用浏览器打开
# （通过 http://127.0.0.1:8765 访问，报告单识别可离线使用，数据始终保存在同一个地址下）
cd "$(dirname "$0")" || exit 1
PORT=8765
URL="http://127.0.0.1:${PORT}/index.html"

ok() { [ "$(curl -s -o /dev/null -m 3 -w '%{http_code}' "${URL}")" = "200" ]; }

if ! ok; then
  # 端口被一个失去响应的旧服务占用时，先结束它
  OLD=$(lsof -nP -t -iTCP:${PORT} -sTCP:LISTEN 2>/dev/null)
  [ -n "${OLD}" ] && kill ${OLD} 2>/dev/null && sleep 1
  nohup python3 -m http.server ${PORT} --bind 127.0.0.1 >/dev/null 2>&1 &
  disown
  for i in 1 2 3 4 5 6; do ok && break; sleep 0.5; done
fi

open "${URL}"
echo ""
echo "  蝴蝶已在浏览器中打开：${URL}"
echo "  这个终端窗口可以直接关闭，不影响使用。"
echo ""
