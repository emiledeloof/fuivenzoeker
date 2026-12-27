---
title: Kubernetes
description: Example manifests, and the numbers that matter.
sidebar:
  order: 3
---

1. Build the image and push it to your registry.
2. Apply the Secret from [the form](../).
3. Adapt and apply this example. It is not in the repository.
4. Add an Ingress or Gateway route that follows [the rules for the proxy](../#the-proxy).

```yaml title="fuivenzoeker.yaml (example)"
apiVersion: v1
kind: PersistentVolumeClaim
metadata:
  name: fuivenzoeker-uploads
spec:
  accessModes: ["ReadWriteMany"]
  resources:
    requests:
      storage: 10Gi
---
apiVersion: apps/v1
kind: Deployment
metadata:
  name: fuivenzoeker
spec:
  replicas: 2
  selector:
    matchLabels: { app: fuivenzoeker }
  template:
    metadata:
      labels: { app: fuivenzoeker }
    spec:
      terminationGracePeriodSeconds: 120
      securityContext:
        runAsNonRoot: true
        runAsUser: 1000
        fsGroup: 1000
      containers:
        - name: app
          image: registry.example.org/fuivenzoeker:1
          ports:
            - containerPort: 3000
          envFrom:
            - secretRef: { name: fuivenzoeker }
          volumeMounts:
            - { name: uploads, mountPath: /data/uploads }
          startupProbe:
            httpGet: { path: /api/health, port: 3000 }
            periodSeconds: 5
            failureThreshold: 60
          readinessProbe:
            httpGet: { path: /api/health, port: 3000 }
            timeoutSeconds: 3
          livenessProbe:
            httpGet: { path: /api/health/live, port: 3000 }
            timeoutSeconds: 3
          lifecycle:
            preStop:
              sleep: { seconds: 5 }
      volumes:
        - name: uploads
          persistentVolumeClaim: { claimName: fuivenzoeker-uploads }
---
apiVersion: v1
kind: Service
metadata:
  name: fuivenzoeker
spec:
  selector: { app: fuivenzoeker }
  ports:
    - port: 80
      targetPort: 3000
```

- **Every pod** needs the same `BETTER_AUTH_SECRET` and the same uploads volume.
- **Connections:** 10 per pod, and twice that during a rolling update. Keep pods × 20 below `max_connections`.
- **Stop time:** mails still waiting go out one by one after SIGTERM. What is not sent in time is lost, so give more than 120 seconds when parties have many ticket holders.
- **Reminders and changed parties:** the pods send these by themselves, never twice, and catch up after downtime. Stopping does not wait for these mails: what is not sent yet is lost, the notifications in the app are not.
- **One pod:** `ReadWriteOnce` is enough, with `strategy: { type: Recreate }`.
- **File system:** the app only writes to `/data/uploads`, so the rest can be read-only.
- **Liveness** leaves the database out on purpose: a restart does not repair a database.
