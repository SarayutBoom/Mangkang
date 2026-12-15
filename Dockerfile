FROM astral/uv:python3.14-alpine

WORKDIR /app

COPY Backend/ .
RUN uv sync --no-dev --no-install-project

EXPOSE 8000
CMD ["uv", "run", "--no-dev", "uvicorn", "main:app", "--host", "0.0.0.0", "--port", "8000"]
