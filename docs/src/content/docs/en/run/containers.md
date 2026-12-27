---
title: With plain containers
description: Building the image and running it on one server with Docker Compose.
sidebar:
  order: 3
---

This runs everything on one server: Postgres, the app, and Caddy as the proxy, which also takes care of the HTTPS certificate. You need Docker with Compose, and a domain name that points to the server.

:::note
The files below are examples to start from. They are not part of the repository.
:::

## 1. Build the image

In a clone of the repository, after [filling in the privacy page](../#before-you-build):

```sh
docker build -t fuivenzoeker:1 .
```

Give every build its own tag, so you always know what is running.

## 2. Write three files

Put them together in an empty directory on the server.

The first is `fuivenzoeker.env`. [Make it with the form](../configuration/), with `postgres` as the database host.

The second is the Compose file. The password must be the same as the database password in `fuivenzoeker.env`.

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

In a Compose file, write a dollar sign in the password as `$$`.

The third is the configuration of the proxy, with your own domain:

```text title="Caddyfile (example)"
parties.example.org {
	header Strict-Transport-Security "max-age=31536000"
	request_body {
		max_size 10MB
	}
	reverse_proxy app:3000
}
```

Caddy passes the `Host` header and replaces `X-Forwarded-For` by itself, as long as visitors reach it directly. Behind another proxy or a CDN you have to tell Caddy which one to trust.

## 3. Start

```sh
docker compose up -d
docker compose logs -f app
```

The app creates its tables on the first start. Open the site, create an account and [make yourself a moderator](../moderators/).

## Another proxy

The same with nginx, inside a `server` block that already has a certificate:

```nginx title="nginx (example)"
client_max_body_size 10m;
add_header Strict-Transport-Security "max-age=31536000" always;
location / {
	proxy_pass http://127.0.0.1:3000;
	proxy_set_header Host $host;
	proxy_set_header X-Forwarded-Proto $scheme;
	# Not $proxy_add_x_forwarded_for: that appends to what the visitor sent.
	proxy_set_header X-Forwarded-For $remote_addr;
}
```

With a proxy outside Compose, publish the port of the app to that proxy only: `ports: ["127.0.0.1:3000:3000"]`.

## A directory instead of a volume

Docker gives a new named volume the right owner. A directory of your own needs it once: `chown 1000:1000 /path/to/uploads`.
