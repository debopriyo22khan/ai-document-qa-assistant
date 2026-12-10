# Deploying to AWS EC2 (Ubuntu + Docker + Nginx)

The finished setup looks like this:

```
Internet ──► EC2 :80 ──► Nginx container ──► FastAPI container (Uvicorn, 2 workers) ──► PostgreSQL container
                                                       ▲                                       │
GitHub push ─► Actions: test ─► build image ─► GHCR ───┘ (pulled on deploy)          Docker volume (data)
```

> **Cost:** a `t2.micro` or `t3.micro` instance may be covered by the AWS Free Tier for new accounts,
> depending on your account's offer. Check the Free Tier page and set a billing alarm before you start.
> Stop or terminate the instance when you no longer need it.

---

## 1. Launch the EC2 instance

1. Sign in to the AWS Console and open **EC2 → Launch instance**.
2. **Name:** `social-media-api`
3. **AMI:** Ubuntu Server 24.04 LTS (or 22.04)
4. **Instance type:** `t2.micro` or `t3.micro`
5. **Key pair:** *Create new key pair* → type RSA → format `.pem` → download it.
   Save it as `D:\Accenture project\keys\social-media-api.pem` (do **not** put it inside the project folder or on GitHub).
6. **Network settings → Security group:** allow
   - SSH (port 22) from **My IP**
   - HTTP (port 80) from **Anywhere**
7. **Storage:** 20 GB gp3.
8. Launch, then copy the instance's **Public IPv4 address**.

Tip: allocate an **Elastic IP** and associate it with the instance so the address does not change when you stop and start it.

## 2. Connect from Windows

Windows 10/11 has OpenSSH built in. In PowerShell:

```powershell
cd "D:\Accenture project\keys"
# Restrict the key file so SSH accepts it
icacls social-media-api.pem /inheritance:r
icacls social-media-api.pem /grant:r "$($env:USERNAME):(R)"

ssh -i social-media-api.pem ubuntu@YOUR_EC2_PUBLIC_IP
```

## 3. Prepare the server (once)

From a second PowerShell window, copy the setup script to the server:

```powershell
scp -i "D:\Accenture project\keys\social-media-api.pem" "D:\Accenture project\social-media-api\scripts\ec2-setup.sh" ubuntu@YOUR_EC2_PUBLIC_IP:~
```

Then on the server:

```bash
bash ec2-setup.sh
exit            # log out and back in so the docker group applies
```

## 4. Create the production `.env` on the server

```bash
ssh -i social-media-api.pem ubuntu@YOUR_EC2_PUBLIC_IP
cd ~/social-media-api
python3 -c "import secrets; print(secrets.token_hex(32))"   # copy the output for SECRET_KEY
python3 -c "import secrets; print(secrets.token_urlsafe(24))"   # copy the output for DATABASE_PASSWORD
nano .env
```

Paste and fill in:

```ini
DATABASE_USERNAME=smapi
DATABASE_PASSWORD=<the generated password>
DATABASE_NAME=social_media_api
DATABASE_PORT=5432
SECRET_KEY=<the generated hex key>
ALGORITHM=HS256
ACCESS_TOKEN_EXPIRE_MINUTES=60
CORS_ORIGINS=*
API_IMAGE=ghcr.io/YOUR-GITHUB-USERNAME/social-media-api:latest
```

Save with `Ctrl+O`, `Enter`, `Ctrl+X`, then `chmod 600 .env`.

## 5. Add GitHub secrets

In your repository: **Settings → Secrets and variables → Actions → New repository secret**

| Name | Value |
|---|---|
| `EC2_HOST` | The EC2 public IP (or Elastic IP) |
| `EC2_USER` | `ubuntu` |
| `EC2_SSH_KEY` | The full contents of `social-media-api.pem`, including the `BEGIN` and `END` lines |

The pipeline uses the built-in `GITHUB_TOKEN` for the container registry, so no Docker Hub account is needed.

## 6. Deploy

Push any commit to `main` (or open **Actions → CI/CD → Run workflow**). The pipeline will:

1. run the linter, migration check and 45 tests
2. build the image and push it to `ghcr.io/<you>/social-media-api`
3. SSH into EC2, copy `docker-compose.prod.yml` and `nginx/nginx.conf`, pull the image, restart, and call `/health`

Open `http://YOUR_EC2_PUBLIC_IP/docs`. 🎉

## 7. Useful commands on the server

```bash
cd ~/social-media-api
docker compose -f docker-compose.prod.yml ps            # container status
docker compose -f docker-compose.prod.yml logs -f api   # API logs
docker compose -f docker-compose.prod.yml restart api
docker compose -f docker-compose.prod.yml exec db psql -U smapi social_media_api   # database shell

# Backup the database
docker compose -f docker-compose.prod.yml exec -T db pg_dump -U smapi social_media_api > backup_$(date +%F).sql
```

Migrations run automatically every time the API container starts (`alembic upgrade head` in `scripts/entrypoint.sh`).

## 8. Optional: HTTPS with a domain

1. Point a domain's A record to the Elastic IP, and allow port 443 in the security group.
2. Simplest route: install Nginx and Certbot on the host, or add a Certbot container, and obtain a
   Let's Encrypt certificate for the domain.
3. Add a `listen 443 ssl;` server block with the certificate paths, and redirect port 80 to 443.

## Troubleshooting

| Problem | Fix |
|---|---|
| `Permission denied (publickey)` | Check the user is `ubuntu`, the key path is right, and you ran the `icacls` commands |
| Browser cannot reach the IP | Security group must allow port 80 from anywhere; check `docker compose ps` |
| `502 Bad Gateway` | The API container is not healthy: check `docker compose logs api` (often a wrong value in `.env`) |
| Deploy job fails at `docker login` | The repository's package must be readable; the workflow logs in with `GITHUB_TOKEN` during the run |
| Deploy job skipped | The `EC2_HOST` secret is missing |
| Out of memory on t2.micro | The setup script adds 1 GB swap; you can also set `WEB_CONCURRENCY=1` in `.env` |
