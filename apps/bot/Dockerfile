FROM python:3.12-slim
WORKDIR /workspace
COPY apps/api/requirements.txt /tmp/api-requirements.txt
COPY apps/bot/requirements.txt /tmp/bot-requirements.txt
RUN pip install --no-cache-dir -r /tmp/api-requirements.txt -r /tmp/bot-requirements.txt
COPY apps/api /workspace/apps/api
COPY apps/bot /workspace/apps/bot
WORKDIR /workspace/apps/bot
CMD ["python", "-m", "bot.main"]
