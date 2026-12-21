# Foto de uma tela da prévia local (docs/frontend.md, "Prévia local").
#   python3 foto.py /conversas conversas.png [altura]
# CLICAR='seletor||outro' clica antes da foto (ex.: abrir um menu).
# Precisa do Playwright para Python e de um Chrome (CHROME=/caminho; padrão /usr/bin/google-chrome).
import os, sys, json, base64, time
from playwright.sync_api import sync_playwright
sess = {"access_token":"x","refresh_token":"y","token_type":"bearer","expires_in":3600,"expires_at":int(time.time())+86400,"user":{"id":"u1","aud":"authenticated","role":"authenticated","email":"a@x"}}
val = "base64-" + base64.urlsafe_b64encode(json.dumps(sess).encode()).decode().rstrip("=")
with sync_playwright() as p:
    b = p.chromium.launch(executable_path=os.environ.get("CHROME", "/usr/bin/google-chrome"), args=["--no-sandbox"])
    c = b.new_context(viewport={"width":1440,"height":int(sys.argv[3]) if len(sys.argv)>3 else 900}, device_scale_factor=1, timezone_id="America/Sao_Paulo", locale="pt-BR")
    c.add_cookies([{"name":"sb-127-auth-token","value":val,"url":"http://127.0.0.1:3000"}])
    pg = c.new_page()
    pg.clock.set_fixed_time(1797618000)  # relógio fixo: 18/12/2026 15:20 (São Paulo), igual aos dados de exemplo
    pg.goto("http://127.0.0.1:3000"+sys.argv[1], wait_until="networkidle", timeout=120000)
    pg.wait_for_timeout(1500)
    for alvo in filter(None, os.environ.get("CLICAR", "").split("||")):
        pg.locator(alvo).first.click()
        pg.wait_for_timeout(600)
    pg.screenshot(path=sys.argv[2], full_page=True)
    b.close()
