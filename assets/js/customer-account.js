(() => {
  const $ = (s) => document.querySelector(s);
  let client, session, account;
  const msg = (s, t) => {
    const el = $(s);
    if (!el) return;
    const text = String(t ?? "");
    el.textContent = text;
    el.hidden = !text.trim();
  };
  const api = async (url, options = {}) => {
    const r = await fetch(url, {
      ...options,
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${session.access_token}`,
        ...(options.headers || {}),
      },
    });
    const data = await r.json().catch(() => ({}));
    if (!r.ok)
      throw new Error(data.error || "Não foi possível concluir a operação.");
    return data;
  };
  const escapeHtml = (v) =>
    String(v ?? "").replace(
      /[&<>"']/g,
      (c) =>
        ({
          "&": "&amp;",
          "<": "&lt;",
          ">": "&gt;",
          '"': "&quot;",
          "'": "&#39;",
        })[c],
    );
  const escapeAttr = (v) => escapeHtml(v);
  const setMode = (mode) => {
    document
      .querySelectorAll("[data-auth-mode]")
      .forEach((b) =>
        b.classList.toggle("active", b.dataset.authMode === mode),
      );
    $("#loginForm").hidden = mode !== "login";
    $("#signupForm").hidden = mode !== "signup";
    msg("#loginMessage", "");
  };
  const load = async () => {
    const localFavoriteIds = (() => {
      try {
        return JSON.parse(localStorage.getItem("passo:favorites") || "[]")
          .map(Number)
          .filter(Number.isInteger);
      } catch (_) {
        return [];
      }
    })();
    await Promise.all(
      localFavoriteIds.map((productId) =>
        api("/api/customer/favorites", {
          method: "POST",
          body: JSON.stringify({ productId }),
        }).catch(() => null),
      ),
    );
    account = await api("/api/customer/me");
    $("#loginPanel").hidden = true;
    $("#accountApp").hidden = false;
    $("#points").textContent = account.loyalty.points.toLocaleString("pt-BR");
    const fullName =
      account.profile?.full_name ||
      account.profile?.name ||
      session?.user?.user_metadata?.full_name ||
      session?.user?.email?.split("@")[0] ||
      "Minha conta";
    const shortName = fullName.trim().split(/\s+/)[0];
    $("#customerHeaderName").textContent = shortName;
    $("#customerAccountLink").querySelector("i").className =
      "fa-solid fa-circle-check";
    try {
      localStorage.setItem(
        "passo:customer-profile",
        JSON.stringify({ name: fullName, email: session?.user?.email || "" }),
      );
    } catch (_) {}
    const p = account.loyalty.points;
    $("#clubLevel").textContent =
      p >= 3000 ? "Nível ELITE" : p >= 1000 ? "Nível GOLD" : "Nível START";
    $("#ordersList").innerHTML = account.orders.length
      ? account.orders
          .map((o) => {
            const status =
              {
                approved: "Pagamento aprovado",
                pending: "Aguardando pagamento",
                rejected: "Pagamento recusado",
                cancelled: "Cancelado",
                creating: "Preparando pedido",
              }[o.status] || o.status;
            const code = o.tracking_code || "";
            const tracking = code
              ? `<div class="account-tracking"><span class="account-tracking-label">Código de rastreio</span><strong>${escapeHtml(code)}</strong><div class="account-tracking-actions"><a class="pill" href="/rastreio.html?codigo=${encodeURIComponent(code)}">Acompanhar pedido</a><button type="button" class="copy-tracking" data-copy-tracking="${escapeAttr(code)}" aria-label="Copiar código de rastreio"><i class="fa-regular fa-copy"></i> Copiar</button></div></div>`
              : o.tracking_url
                ? `<a class="pill" href="${escapeAttr(o.tracking_url)}" target="_blank" rel="noopener">Rastrear na transportadora</a>`
                : `<span class="muted">Código de rastreio disponível após o envio</span>`;
            return `<div class="item-row"><div><b>${escapeHtml(o.order_number || o.id.slice(0, 8))}</b><div class="muted">${new Date(o.created_at).toLocaleDateString("pt-BR")} · ${status}</div><div class="muted">${(o.items || []).map((i) => escapeHtml(i.name)).join(", ")}</div></div><div class="account-order-total"><b>${(Number(o.total_cents) / 100).toLocaleString("pt-BR", { style: "currency", currency: "BRL" })}</b>${tracking}</div></div>`;
          })
          .join("")
      : '<p class="muted">Ainda não há pedidos vinculados a este e-mail.</p>';
    $("#addressesList").innerHTML =
      account.addresses
        .map(
          (a) =>
            `<div class="item-row address-row"><div><b>${escapeHtml(a.label)}</b><div class="muted">${escapeHtml(a.recipient)} · ${escapeHtml(a.address)}, ${escapeHtml(a.number)}${a.complement ? `, ${escapeHtml(a.complement)}` : ""} — ${escapeHtml(a.neighborhood)}, ${escapeHtml(a.city)}/${escapeHtml(a.state)} · CEP ${escapeHtml(a.cep)}</div></div><div class="address-actions">${a.is_default ? '<span class="pill">Principal</span>' : ""}<button class="address-delete" type="button" data-delete-address="${escapeAttr(a.id)}" aria-label="Excluir endereço ${escapeAttr(a.label)}"><i class="fa-regular fa-trash-can"></i> Excluir</button></div></div>`,
        )
        .join("") || '<p class="muted">Você ainda não salvou endereços.</p>';
    const favoriteIds = (() => {
      try {
        return JSON.parse(localStorage.getItem("passo:favorites") || "[]").map(
          Number,
        );
      } catch (_) {
        return [];
      }
    })();
    const favoriteNames = {
      1: "Breeze Knit",
      2: "Cloud Walk",
      3: "Daily Ease",
      4: "Move Air",
      5: "Pace Pro",
      6: "Terra Move",
      7: "Trail Flex",
      8: "Urban Flow",
    };
    const favoriteItems = [
      ...new Set([
        ...favoriteIds,
        ...(account.favorites || []).map((f) =>
          Number(
            typeof f === "object" ? f.product_id || f.productId || f.id : f,
          ),
        ),
      ]),
    ].filter((id) => favoriteNames[id]);
    $("#favoritesList").innerHTML = favoriteItems.length
      ? favoriteItems
          .map(
            (id) =>
              `<div class="item-row favorite-account-row"><div><i class="fa-solid fa-heart"></i> <b>${favoriteNames[id]}</b></div><a class="pill" href="/#colecao">Ver produto <i class="fa-solid fa-arrow-up-right-from-square"></i></a></div>`,
          )
          .join("")
      : '<p class="muted">Nenhum favorito salvo ainda. Toque no coração de um produto para adicioná-lo aqui.</p>';
    $("#pointsHistory").innerHTML =
      account.loyalty.history
        .map(
          (x) =>
            `<div class="item-row"><span>${escapeHtml(x.description)}</span><b>${x.points > 0 ? "+" : ""}${x.points} pts</b></div>`,
        )
        .join("") ||
      '<p class="muted">Seus pontos aparecerão aqui após a primeira compra aprovada.</p>';
  };
  document
    .querySelectorAll("[data-auth-mode]")
    .forEach((b) =>
      b.addEventListener("click", () => setMode(b.dataset.authMode)),
    );
  document.querySelectorAll("[data-toggle-password]").forEach((b) =>
    b.addEventListener("click", () => {
      const input = $("#" + b.dataset.togglePassword);
      const visible = input.type === "password";
      input.type = visible ? "text" : "password";
      b.innerHTML = visible
        ? '<i class="fa-regular fa-eye-slash"></i>'
        : '<i class="fa-regular fa-eye"></i>';
      b.setAttribute("aria-label", visible ? "Ocultar senha" : "Mostrar senha");
    }),
  );
  $("#loginForm").addEventListener("submit", async (e) => {
    e.preventDefault();
    msg("#loginMessage", "Verificando seus dados...");
    try {
      const { data, error } = await client.auth.signInWithPassword({
        email: $("#email").value.trim(),
        password: $("#loginPassword").value,
      });
      if (error) throw error;
      session = data.session;
      await load();
    } catch (err) {
      msg(
        "#loginMessage",
        err.message === "Invalid login credentials"
          ? "E-mail ou senha incorretos. Confira os dados ou recupere sua senha."
          : err.message,
      );
    }
  });
  $("#signupForm").addEventListener("submit", async (e) => {
    e.preventDefault();
    const password = $("#signupPassword").value;
    if (password !== $("#signupPasswordConfirm").value) {
      msg("#loginMessage", "As senhas não coincidem.");
      return;
    }
    msg("#loginMessage", "Criando sua conta...");
    try {
      const { data, error } = await client.auth.signUp({
        email: $("#signupEmail").value.trim(),
        password,
        options: {
          data: { full_name: $("#signupName").value.trim() },
          emailRedirectTo: location.origin + "/minha-conta.html",
        },
      });
      if (error) throw error;
      if (data.session) {
        session = data.session;
        await load();
      } else {
        msg(
          "#loginMessage",
          "Cadastro iniciado! Confira seu e-mail para confirmar a conta e depois entre com sua senha.",
        );
        setMode("login");
        $("#email").value = $("#signupEmail").value.trim();
      }
    } catch (err) {
      msg("#loginMessage", err.message);
    }
  });
  $("#forgotPassword").addEventListener("click", () => {
    $("#resetEmail").value = $("#email").value.trim();
    $("#resetMessage").textContent = "";
    $("#resetMessage").classList.remove("error");
    $("#resetModal").hidden = false;
    setTimeout(() => $("#resetEmail").focus(), 80);
  });
  $("#closeReset").addEventListener(
    "click",
    () => ($("#resetModal").hidden = true),
  );
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && !$("#resetModal").hidden)
      $("#resetModal").hidden = true;
  });
  $("#resetModal").addEventListener("click", (e) => {
    if (e.target === $("#resetModal")) $("#resetModal").hidden = true;
  });
  $("#resetForm").addEventListener("submit", async (e) => {
    e.preventDefault();
    const email = $("#resetEmail").value.trim();
    const button = e.currentTarget.querySelector("button[type=submit]");
    button.disabled = true;
    button.innerHTML =
      '<i class="fa-solid fa-spinner fa-spin"></i> Enviando mensagem...';
    msg("#resetMessage", "");
    $("#resetMessage").classList.remove("error");
    try {
      const { error } = await client.auth.resetPasswordForEmail(email, {
        redirectTo: location.origin + "/minha-conta.html",
      });
      if (error) throw error;
      msg(
        "#resetMessage",
        `Pronto! Se ${email} estiver cadastrado, você receberá um e-mail com o link para criar uma nova senha. Confira também o spam e as promoções.`,
      );
      $("#resetMessage").classList.remove("error");
    } catch (err) {
      msg(
        "#resetMessage",
        err.message === "Email rate limit exceeded"
          ? "Aguarde alguns minutos antes de solicitar outro link."
          : err.message,
      );
      $("#resetMessage").classList.add("error");
    } finally {
      button.disabled = false;
      button.innerHTML =
        '<i class="fa-regular fa-paper-plane"></i> Enviar link para meu e-mail';
    }
  });
  $("#newPasswordForm").addEventListener("submit", async (e) => {
    e.preventDefault();
    if ($("#newPassword").value !== $("#newPasswordConfirm").value) {
      msg("#newPasswordMessage", "As senhas não coincidem.");
      return;
    }
    msg("#newPasswordMessage", "Salvando...");
    try {
      const { error } = await client.auth.updateUser({
        password: $("#newPassword").value,
      });
      if (error) throw error;
      $("#newPasswordModal").hidden = true;
      msg(
        "#loginMessage",
        "Senha atualizada com sucesso. Você já pode acessar sua conta.",
      );
    } catch (err) {
      msg("#newPasswordMessage", err.message);
    }
  });
  $("#logout").addEventListener("click", () => client.auth.signOut());
  $("#ordersList").addEventListener("click", async (e) => {
    const button = e.target.closest("[data-copy-tracking]");
    if (!button) return;
    try {
      await navigator.clipboard.writeText(button.dataset.copyTracking);
      button.innerHTML = '<i class="fa-solid fa-check"></i> Copiado';
      setTimeout(() => {
        button.innerHTML = '<i class="fa-regular fa-copy"></i> Copiar';
      }, 1800);
    } catch (_) {
      msg(
        "#ordersList",
        "Não foi possível copiar automaticamente. Selecione o código para copiá-lo.",
      );
    }
  });
  document.querySelectorAll("[data-tab]").forEach((b) =>
    b.addEventListener("click", () => {
      document
        .querySelectorAll("[data-tab]")
        .forEach((x) => x.classList.toggle("active", x === b));
      ["orders", "favorites", "addresses", "rewards"].forEach(
        (t) => ($("#tab-" + t).hidden = t !== b.dataset.tab),
      );
    }),
  );
  $("#addressForm").addEventListener("submit", async (e) => {
    e.preventDefault();
    const data = Object.fromEntries(new FormData(e.currentTarget).entries());
    data.is_default = !!e.currentTarget.is_default.checked;
    try {
      await api("/api/customer/addresses", {
        method: "POST",
        body: JSON.stringify(data),
      });
      e.currentTarget.reset();
      await load();
      alert("Endereço salvo com sucesso.");
    } catch (err) {
      alert(err.message);
    }
  });
  $("#addressesList").addEventListener("click", async (e) => {
    const button = e.target.closest("[data-delete-address]");
    if (!button) return;
    const id = button.dataset.deleteAddress;
    if (!confirm("Tem certeza de que deseja excluir este endereço?")) return;
    button.disabled = true;
    try {
      await api("/api/customer/addresses", {
        method: "DELETE",
        body: JSON.stringify({ id }),
      });
      await load();
    } catch (err) {
      alert(err.message);
      button.disabled = false;
    }
  });
  async function init() {
    try {
      const cfg = await fetch("/api/public-config").then((r) => r.json());
      if (!cfg.supabaseUrl || !cfg.supabaseAnonKey)
        throw new Error(cfg.error || "Configuração de login indisponível.");
      client = window.supabase.createClient(
        cfg.supabaseUrl,
        cfg.supabaseAnonKey,
      );
      const {
        data: { session: s },
      } = await client.auth.getSession();
      session = s;
      const {
        data: { subscription },
      } = client.auth.onAuthStateChange(async (event, s) => {
        session = s;
        if (event === "PASSWORD_RECOVERY") {
          $("#newPasswordModal").hidden = false;
          return;
        }
        if (s) {
          try {
            await load();
          } catch (e) {
            msg("#loginMessage", e.message);
            $("#loginPanel").hidden = false;
            $("#accountApp").hidden = true;
          }
        } else {
          $("#loginPanel").hidden = false;
          $("#accountApp").hidden = true;
          const headerName = $("#customerHeaderName");
          if (headerName) headerName.textContent = "Minha conta";
          const accountLink = $("#customerAccountLink");
          const accountIcon = accountLink?.querySelector("i");
          if (accountIcon) accountIcon.className = "fa-regular fa-user";
          try {
            localStorage.removeItem("passo:customer-profile");
          } catch (_) {}
        }
      });
      if (session) {
        try {
          await load();
        } catch (e) {
          msg("#loginMessage", e.message);
        }
      }
      if (location.hash.includes("type=recovery"))
        $("#newPasswordModal").hidden = false;
    } catch (e) {
      msg("#loginMessage", e.message);
    }
  }
  init();
})();
