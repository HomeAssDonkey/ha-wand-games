FROM python:3.13-alpine

ENV PYTHONUNBUFFERED=1

COPY requirements.txt /app/requirements.txt
RUN pip install --no-cache-dir -r /app/requirements.txt

COPY server.py /app/server.py
COPY web /app/web

EXPOSE 8098
CMD ["python3", "/app/server.py"]
