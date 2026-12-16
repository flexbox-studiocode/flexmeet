# Infrastructure Audit — FlexMeet Production

**Audit date:** 2026-12-16  
**Auditor:** System/DevOps automation  
**VPS:** flexbox-16419 | 217.216.146.40  
**DNS:** flexmeet.flexbox.web.id → 217.216.146.40 (A record)

## VPS Hardware & OS

| Item | Value |
|------|-------|
| OS | Ubuntu 24.04.5 LTS (Noble) |
| Kernel | 6.8.0-147-generic x86_64 |
| Virtualization | KVM |
| CPU | 2 vCPU (Intel Xeon E5-2696 v4 @ 2.20GHz) |
| RAM | 3.8 GiB total (2.1 GiB available) |
| Swap | 0 B |
| Disk / (ext4) | 38 GB total, 17 GB used, 22 GB free (44%) |

## Runtime Environment

| Item | Value |
|------|-------|
| Docker | 29.10.1 |
| Docker Compose | v5.8.1 |
| Firewall | `ufw` inactive |
| Load | 0.21 / 0.29 / 0.33 |

## Port Listeners

| Port | Process | Purpose |
|------|---------|---------|
| 22/tcp | sshd | SSH |
| 80/tcp | coolify-proxy (traefik) | HTTP → HTTPS |
| 443/tcp | coolify-proxy (traefik) | HTTPS |
| 8000/tcp | Coolify UI/API (mapped) | Coolify dashboard |
| 8080/tcp | Coolify API internal | Coolify proxy |
| 6001-6002/tcp | Coolify tunnels | Coolify port forwarding |
| 9000/tcp | Coolify internal | Coolify |

## Existing Docker Resources (untouched)

- coolify (v4.7.11), coolify-db (postgres:15-alpine), coolify-redis (redis:7-alpine)
- coolify-sentinel, coolify-proxy (traefik:v3.7)
- Existing apps under destination 0 were left intact: flexbox-linktree, etc.
- Existing standalone PostgreSQL: postgresql-database-aswul0ozryb1hxawjfzjsnwj

No containers were stopped, removed, or restarted during this audit. No ports belonging to other applications were modified.

## Coolify Installation

- Version: 4.7.11
- Root: `/data/coolify`
- Project used: FlexBox (uuid `32enjjomebsxd77x9llygw9v`)
- Environment: production (`ksfwczgsk046yv7ownwpptgq`)
- Destination: standalone docker `coolify` (`eyprbhydx9amjlyl6igmlz5z`)
- Certificate resolver: Let's Encrypt (`traefik_certificate_resolver=letsencrypt`)

## DNS Verification

| Resolver | Result |
|----------|--------|
| Local system resolver | flexmeet.flexbox.web.id → 217.216.146.40 |
| 1.1.1.1 | 217.216.146.40 |
| 8.8.8.8 | 217.216.146.40 |

DNS propagated to public resolvers before HTTPS certificate issuance.

## Capacity Assessment

VPS matches quoted size (2 vCPU / 4 GB RAM / 40 GB NVMe). 22 GB disk free, 2.1 GB RAM available. PostgreSQL container limited to 0.75 CPU / 768 MB RAM (384 MB reservation). Next.js app limited to 1.0 CPU / 1024 MB RAM (384 MB reservation). Combined runtime memory reservation ~768 MB, leaving headroom for OS and other Coolify services.

## Findings

1. Coolify already running with reverse proxy and ACME/Let's Encrypt — reusable.
2. No existing FlexMeet application; created fresh `flexmeet-production` app + `flexmeet-postgres-production` database.
3. Disk sufficient; no resource constraints requiring app downgrade.
4. Firewall inactive; security handled by container network isolation (database `is_public: false`, no port mapping).
