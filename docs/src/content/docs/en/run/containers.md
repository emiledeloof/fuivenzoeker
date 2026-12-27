---
title: Plain containers
description: One server with Docker Compose and Caddy.
sidebar:
  order: 2
---

These files are examples, they are not in the repository.

1. Build the image in a clone: `docker build -t fuivenzoeker:1 .`
2. In an empty directory on the server, save `fuivenzoeker.env` from [the form](../), with `postgres` as the database host.
3. Add the two files below, with your domain and the same database password. Write `$` in it as `$$`.
4. Run `docker compose up -d`. The app creates its tables.

```yaml title="compose.yaml (example)"
services:
  postgres:
    image: postgres:18-alpine
    environment:
      POSTGRES_USER: fuivenzoeker
      POSTGRES_DB: fuivenzoeker
      POSTGRES_PASSWORD: "THE_DATABASE_PASSWORD"
    volumes: ["postgres:/var/lib/postgresql"]
    healthcheck:
      test: ["CMD", "pg_isready", "-U", "fuivenzoeker"]
      interval: 5s
      retries: 10
    restart: unless-stopped
  app:
    image: fuivenzoeker:1
    env_file: fuivenzoeker.env
    volumes: ["uploads:/data/uploads"]
    depends_on:
      postgres: { condition: service_healthy }
    restart: unless-stopped
    stop_grace_period: 2m
  caddy:
    image: caddy:2-alpine
    ports: ["80:80", "443:443"]
    volumes:
      - ./Caddyfile:/etc/caddy/Caddyfile:ro
      - caddy:/data
    restart: unless-stopped
volumes:
  postgres:
  uploads:
  caddy:
```

```text title="Caddyfile (example)"
parties.example.org {
	header Strict-Transport-Security "max-age=31536000"
	request_body {
		max_size 10MB
	}
	reverse_proxy app:3000
}
```

Caddy overwrites `X-Forwarded-For` by itself, unless it sits behind another proxy. With nginx, use `$remote_addr` for that header, not `$proxy_add_x_forwarded_for`.

A directory instead of the `uploads` volume must belong to user 1000.
