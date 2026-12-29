// Extra answers under the plan: take-home pay after taxes, how long savings last, what a survivor option costs,
// and the FERS military buyback. They used to be separate calculators; now each one starts from the plan's own numbers
// and can be adjusted in place. planner.js fires "plan:shown" with the plan each time the results are drawn.
(function () {
  var $ = function (id) { return document.getElementById(id); };
  var usd = function (v) { return Math.round(v).toLocaleString("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 }); };
  var num = function (v, d) { return v.toLocaleString("en-US", { minimumFractionDigits: d, maximumFractionDigits: d }); };
  function v(id) { var x = parseFloat($(id).value); return isFinite(x) ? Math.max(0, x) : 0; }
  function step(t, calc, src) { return "<li><strong>" + t + "</strong><span class=\"calc\">" + calc + "</span>" + (src ? '<span class="src">Source: ' + src + "</span>" : "") + "</li>"; }
  function a(url, label) { return '<a href="' + url + '" target="_blank" rel="noopener">' + label + "</a>"; }
  function field(id, label, value, kind, help, attrs) {
    return '<div class="field"><label for="' + id + '">' + label + '</label><div class="' + (kind || "plain") + '"><input type="number" id="' + id + '" value="' + value + '" min="0" ' + (attrs || 'step="1"') + ' inputmode="decimal"></div>' + (help ? '<span class="help">' + help + "</span>" : "") + "</div>";
  }
  function box(id, title, body) {
    return '<details class="extra" id="' + id + '"><summary><span class="extra-t">' + title + '</span><span class="extra-a" id="' + id + '-a"></span></summary><div class="extra-body">' + body + "</div></details>";
  }

  // ---------- federal tax, tax year 2027 (IRS Rev. Proc. 2026-35, November 2026, and the 2025 law's senior deduction) ----------
  var TAX_YEAR = 2027;
  var TAX = {
    mfj: { brackets: [[25600, .10], [104050, .12], [218250, .22], [416650, .24], [529100, .32], [793650, .35], [Infinity, .37]], std: 33200, aged: 1700, ss: [32000, 44000, 6000], senior: 150000 },
    single: { brackets: [[12800, .10], [52025, .12], [109125, .22], [208325, .24], [264550, .32], [661375, .35], [Infinity, .37]], std: 16600, aged: 2100, ss: [25000, 34000, 4500], senior: 75000 }
  };
  function bracketTax(t, inc) { var prev = 0, out = 0; t.brackets.forEach(function (b) { if (inc > prev) out += (Math.min(inc, b[0]) - prev) * b[1]; prev = b[0]; }); return out; }
  function afterTax(o) {
    var t = TAX[o.status], base = o.pen + o.wd, ss = o.ss, prov = base + ss / 2, b1 = t.ss[0], b2 = t.ss[1];
    var taxableSS = prov <= b1 ? 0 : prov <= b2 ? Math.min(ss / 2, (prov - b1) / 2) : Math.min(.85 * ss, .85 * (prov - b2) + Math.min(ss / 2, t.ss[2]));
    var agi = base + taxableSS, std = t.std + o.n65 * t.aged;
    var senior = Math.max(0, o.n65 * 6000 - .06 * Math.max(0, agi - t.senior));
    var taxable = Math.max(0, agi - std - senior), fed = bracketTax(t, taxable), state = base * o.rate;
    return { taxableSS: taxableSS, prov: prov, b1: b1, b2: b2, agi: agi, std: std, senior: senior, taxable: taxable, fed: fed, state: state, gross: base + ss, net: base + ss - fed - state - o.health * 12 };
  }

  var ctx = null;
  function render(d) {
    ctx = d;
    var inp = d.inp, plan = d.plan, S = d.S, p = plan.pension, sav = plan.sav;
    var fullAge = Math.max(plan.ret, plan.ss.none || !plan.ss.monthly ? 0 : plan.ss.claim, plan.spouse ? plan.spouse.start : 0);
    var inc = window.Planner.incomeAt(inp, plan, fullAge);
    var pen = 0, wd = 0, ss = 0;
    inc.parts.forEach(function (x) { if (x.k === "ss" || x.k === "spouse") ss += x.v; else if (x.k === "iap") wd += x.v; else pen += x.v; });
    var ageAtFull = Math.floor(fullAge / 12);
    var n65 = (ageAtFull >= 65 ? 1 : 0) + (inp.married && ageAtFull - Math.round(inp.spOffset / 12) >= 65 ? 1 : 0);
    var out = [];

    out.push(box("x-tax", "Take-home pay after taxes", '<p>Starting from your plan once everything has started, at age ' + ageAtFull + ', using ' + TAX_YEAR + ' federal tax rules. Change any amount to see the effect. Monthly amounts.</p>' +
      '<div class="fields">' + field("t-pen", "Pension" + (plan.sup ? " and supplement" : ""), Math.round(pen), "money", null, 'step="50"') + field("t-wd", "Savings withdrawals", Math.round(wd), "money", null, 'step="50"') +
      field("t-ss", "Social Security" + (inp.married ? " (both of you)" : ""), Math.round(ss), "money", null, 'step="50"') + "</div>" +
      '<div class="fields"><div class="field"><label for="t-status">Filing status</label><select id="t-status"><option value="single"' + (inp.married ? "" : " selected") + '>Single</option><option value="mfj"' + (inp.married ? " selected" : "") + '>Married filing jointly</option></select></div>' +
      field("t-65", "People 65 or older on the return", n65, "plain", null, 'step="1" max="2"') +
      field("t-state", "State income tax rate (%)", 0, "plain", 'Use 0 in states with no income tax, or that don\'t tax pensions. See <a href="../guides/how-pensions-are-taxed/#state-tax">state tax on pensions</a>.', 'step="0.25" max="15"') +
      field("t-health", "Health premiums", 0, "money", "Medicare, FEHB or retiree plan, a month.", 'step="10"') + "</div>" +
      '<p class="lead" id="t-lead"></p><details class="how"><summary>How we worked this out</summary><div class="how-body"><ol class="steps" id="t-steps"></ol></div></details>'));

    if (sav.total > 0.5) {
      out.push(box("x-last", "How long your savings would last", '<p>Your ' + S.savingsLong + ' at retirement, taken out a set amount each month while the rest keeps growing.</p>' +
        '<div class="fields">' + field("l-bal", "Balance at retirement", Math.round(sav.total), "money", null, 'step="1000"') + field("l-take", "You take out each month", Math.round(sav.pay20), "money", null, 'step="50"') +
        field("l-ret", "Yearly growth (%)", 4, "plain", null, 'step="0.5" max="12"') + field("l-raise", "Raise what you take each year by (%)", 0, "plain", "To keep up with prices.", 'step="0.5" max="10"') + "</div>" +
        '<p class="lead" id="l-lead"></p><div class="tablewrap"><table class="stack"><thead><tr><th>Age</th><th>Taking out</th><th>Left in the account</th></tr></thead><tbody id="l-rows"></tbody></table></div>'));
    }

    if (inp.married && inp.system !== "other") {
      var surv = p.survivorMonthly || 0;
      out.push(box("x-surv", "What a survivor option costs", '<p>A survivor option lowers your payment while you\'re alive so your spouse keeps getting part of it after you die. Fill in the amounts from your system\'s estimate to see which pays your household more in total.</p>' +
        '<div class="fields">' + field("s-single", "Pays only you", Math.round(p.single || p.monthly), "money", "A month, for life.", 'step="10"') + field("s-joint", "With a survivor option", Math.round(p.optUnknown || !surv ? (p.single || p.monthly) * 0.9 : p.monthly), "money", "Your reduced payment.", 'step="10"') +
        field("s-surv", "Your spouse would get", Math.round(surv || (p.single || p.monthly) * 0.45), "money", "A month, after you die.", 'step="10"') + field("s-to", "Your spouse lives to age", 90, "plain", null, 'step="1" max="110"') + "</div>" +
        (p.optUnknown || !surv ? '<p class="tip">We filled in a 10% cut and a 50% survivor share as a starting point. Your system figures the real amounts from both your ages.</p>' : "") +
        '<p class="lead" id="s-lead"></p><div class="tablewrap"><table class="stack"><thead><tr><th>If you die at</th><th>Pays only you</th><th>Survivor option</th><th>Pays more</th></tr></thead><tbody id="s-rows"></tbody></table></div>'));
    }

    if (inp.system === "fers" && inp.milPay > 0 && inp.milMonths > 0) {
      out.push(box("x-mil", "Your military buyback", '<p>The deposit to add ' + inp.milMonths + ' months of military service to your FERS annuity, and how long it takes to pay for itself.</p><p class="lead" id="m-lead"></p><ol class="steps" id="m-steps"></ol>'));
    }

    $("extras").innerHTML = out.length ? '<section class="section"><h2>More answers for your plan</h2><p>Tap any line to open it.</p><div class="extras">' + out.join("") + "</div></section>" : "";
    $("extras").querySelectorAll("input, select").forEach(function (el) { el.addEventListener("input", run); el.addEventListener("change", run); });
    run();
  }

  function run() {
    if (!ctx) return;
    var inp = ctx.inp, plan = ctx.plan, S = ctx.S;
    if ($("t-pen")) {
      var o = { status: $("t-status").value, n65: Math.min(Math.round(v("t-65")), $("t-status").value === "single" ? 1 : 2), pen: v("t-pen") * 12, wd: v("t-wd") * 12, ss: v("t-ss") * 12, rate: v("t-state") / 100, health: v("t-health") };
      var r = afterTax(o);
      $("x-tax-a").textContent = "About " + usd(r.net / 12) + " a month";
      $("t-lead").innerHTML = "From " + usd(r.gross / 12) + " a month before taxes, you'd keep about<big>" + usd(r.net / 12) + " a month</big>after federal tax of " + usd(r.fed / 12) + (r.state ? ", state tax of " + usd(r.state / 12) : "") + (o.health ? " and health premiums of " + usd(o.health) : "") + ".";
      var irs = a("https://www.irs.gov/irb/2026-48_IRB", "IRS Rev. Proc. 2026-35");
      $("t-steps").innerHTML = [
        step("Taxable Social Security: " + usd(r.taxableSS) + " a year", "Your other income plus half your Social Security is " + usd(r.prov) + ". Above " + usd(r.b1) + " up to half of it is taxable, and above " + usd(r.b2) + " up to 85%.", a("https://www.irs.gov/publications/p915", "IRS Publication 915")),
        step("Adjusted gross income: " + usd(r.agi), usd(o.pen + o.wd) + " pension and withdrawals + " + usd(r.taxableSS) + " taxable Social Security", null),
        step("Standard deduction: " + usd(r.std), usd(TAX[o.status].std) + (o.n65 ? " + " + o.n65 + " × " + usd(TAX[o.status].aged) + " for age 65 or older" : ""), irs),
        step("Senior deduction: " + usd(r.senior), o.n65 ? o.n65 + " × $6,000, reduced by 6% of income over " + usd(TAX[o.status].senior) + ". It runs for tax years 2025 through 2028." : "Only for people 65 or older.", a("https://www.irs.gov/newsroom/working-families-tax-cuts-individuals-and-workers", "IRS: new deduction for seniors")),
        step("Federal income tax: " + usd(r.fed) + " a year", TAX_YEAR + " tax rates on taxable income of " + usd(r.taxable) + ". Some public safety retirees can also exclude up to $3,000 of health premiums.", irs),
        step("State income tax: " + usd(r.state) + " a year", num(o.rate * 100, 2) + "% of " + usd(o.pen + o.wd) + ". Social Security left out, since most states don't tax it.", null)
      ].join("");
    }
    if ($("l-bal")) {
      var bal = v("l-bal"), take = v("l-take"), g = v("l-ret") / 100, raise = v("l-raise") / 100, age = Math.floor(plan.ret / 12);
      var mr = Math.pow(1 + g, 1 / 12) - 1, b = bal, w = take, months = 0, rows = [];
      while (b > 0 && months < 600) { if (months % 12 === 0) { if (months) w *= 1 + raise; rows.push([age + months / 12, w, b]); } b = b * (1 + mr) - w; months++; }
      var yrs = Math.floor(months / 12);
      var lasts = months >= 600 ? "50+ years" : yrs + (yrs === 1 ? " year" : " years") + (months % 12 ? " and " + (months % 12) + (months % 12 === 1 ? " month" : " months") : "");
      $("x-last-a").textContent = take ? (months >= 600 ? "Lasts 50+ years" : "Lasts to about age " + (age + yrs)) : "";
      $("l-lead").innerHTML = !take ? "Enter a monthly amount to see how long it would last." : "At " + usd(take) + " a month" + (raise ? ", rising " + num(raise * 100, 1) + "% a year," : "") + " your savings would last<big>" + lasts + "</big>" + (months >= 600 ? "Your growth covers what you take out." : "until about age " + (age + yrs) + ".");
      $("l-rows").innerHTML = take ? rows.filter(function (x, i) { return i % 5 === 0 || i === rows.length - 1; }).map(function (x) {
        return "<tr><td>" + x[0] + '</td><td data-label="Taking out">' + usd(x[1]) + ' a month</td><td data-label="Left in the account">' + usd(Math.max(0, x[2])) + "</td></tr>";
      }).join("") : "";
    }
    if ($("s-single")) {
      var s = v("s-single"), j = v("s-joint"), sv = v("s-surv"), to = Math.round(v("s-to")), me = Math.floor(plan.ret / 12);
      var spNow = me - Math.round(inp.spOffset / 12), spDiesAt = to - spNow + me, cost = s - j;
      var totals = function (die) { var you = Math.max(0, die - me) * 12, after = Math.max(0, spDiesAt - die) * 12; return { single: s * you, joint: j * you + sv * after }; };
      var be = null;
      for (var x = me; x <= spDiesAt; x += 1 / 12) { var tt = totals(x); if (tt.joint >= tt.single) be = x; }
      $("x-surv-a").textContent = cost > 0 ? "Costs " + usd(cost) + " a month" : "";
      $("s-lead").innerHTML = cost <= 0 ? "Enter a survivor-option amount lower than the amount that pays only you." :
        "The survivor option costs you<big>" + usd(cost) + " a month</big>while you're alive. In return your spouse would get " + usd(sv) + " a month after you die." +
        (be ? " If your spouse lives to " + to + ", it pays your household more in total if you die before about age <strong>" + Math.floor(be) + "</strong>." : " If your spouse lives to " + to + ", paying only you comes out ahead in total whenever you die.");
      var rws = [];
      for (var dd = Math.ceil((me + 5) / 5) * 5; dd <= Math.max(me + 35, 100); dd += 5) rws.push(dd);
      $("s-rows").innerHTML = cost > 0 ? rws.map(function (dd) {
        var t2 = totals(dd), better = t2.joint > t2.single ? "Survivor option" : t2.joint < t2.single ? "Pays only you" : "Same";
        return "<tr><td>" + dd + (dd >= spDiesAt ? " (after your spouse)" : "") + '</td><td data-label="Pays only you">' + usd(t2.single) + '</td><td data-label="Survivor option">' + usd(t2.joint) + '</td><td data-label="Pays more">' + better + "</td></tr>";
      }).join("") : "";
    }
    if ($("m-lead")) {
      var dep = inp.milPay * 0.03;
      var without = S.pension(Object.assign({}, inp, { milPay: 0 }), plan.ret), extra = plan.pension.monthly - (without.eligible ? without.monthly : 0);
      var payback = extra > 0 ? dep / (extra * 12) : 0;
      $("x-mil-a").textContent = "Deposit about " + usd(dep);
      $("m-lead").innerHTML = "Your deposit would be about<big>" + usd(dep) + "</big>before interest. It adds about <strong>" + usd(extra) + " a month</strong> to your annuity for life" + (payback ? ", so it pays for itself in about <strong>" + num(payback, 1) + " years</strong> of retirement." : ".") +
        (!without.eligible ? " Without it, you couldn't retire at this age at all." : "");
      $("m-steps").innerHTML = [
        step("Deposit: " + usd(dep), "3% of " + usd(inp.milPay) + " military basic pay. Service in 1999 is 3.25% and in 2000 is 3.4%, so it can be a little more. Interest starts two years after you were first hired under FERS.", a("https://www.opm.gov/retirement-center/fers-information/service-credit/", "OPM: Service credit")),
        step("Extra annuity: " + usd(extra) + " a month", "Your annuity with the military service minus your annuity without it.", a("https://www.opm.gov/retirement-center/fers-information/computation/", "OPM: FERS computation")),
        step("Pays for itself in " + num(payback, 1) + " years", usd(dep) + " ÷ " + usd(extra * 12) + " a year. FERS raises after 62 would shorten this.", null),
        step("If you get military retired pay", "You usually have to waive it to count the service, unless it's for a combat disability or reserve retirement at 60. See the <a href=\"../guides/fers-military-buyback/\">military buyback guide</a>.", null)
      ].join("");
    }
  }

  document.addEventListener("plan:shown", function (e) { render(e.detail); });
  // A printed plan shows everything, so open every fold first.
  window.addEventListener("beforeprint", function () { document.querySelectorAll("#results details").forEach(function (d) { d.open = true; }); });
})();
