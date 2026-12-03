"""UI smoke test: loads the unpacked extension in headless Chrome, visits every tab/sub-tab in dark and light,
checks drafts, examples and the time zone picker, and fails on any console/page error.
Usage: python3 dev/smoke.py [--shots DIR]   (needs: pip install playwright; a Chrome/Chromium binary)"""
import asyncio, os, shutil, sys, tempfile
from playwright.async_api import async_playwright
EXT = os.path.abspath(os.path.join(os.path.dirname(__file__), ".."))
CHROME = next((p for p in ("/usr/bin/google-chrome", "/usr/bin/chromium", "/usr/bin/chromium-browser") if os.path.exists(p)), None)
SHOTS = sys.argv[sys.argv.index("--shots") + 1] if "--shots" in sys.argv else None
fails = []
async def drag_manual(pg, src, dst_selector):
    """Mouse drag for targets that only appear once a drag has started (e.g. a group's bottom strip)."""
    b = await src.bounding_box(); await pg.mouse.move(b["x"] + b["width"] / 2, b["y"] + b["height"] / 2); await pg.mouse.down()
    await pg.mouse.move(b["x"] + 30, b["y"] + 30, steps=4); await pg.wait_for_timeout(100)
    t = await pg.locator(dst_selector).first.bounding_box()
    await pg.mouse.move(t["x"] + t["width"] / 2, t["y"] + t["height"] / 2, steps=6); await pg.wait_for_timeout(100); await pg.mouse.up()

async def drag_to_row(pg, src, target, frac=0.85):
    """Like drag_manual, but aims at a locator measured after the drag starts (drop strips shift the layout)."""
    b = await src.bounding_box(); await pg.mouse.move(b["x"] + b["width"] / 2, b["y"] + b["height"] / 2); await pg.mouse.down()
    await pg.mouse.move(b["x"] + 30, b["y"] + 30, steps=4); await pg.wait_for_timeout(100)
    t = await target.bounding_box()
    await pg.mouse.move(t["x"] + 60, t["y"] + t["height"] * frac, steps=6); await pg.wait_for_timeout(100); await pg.mouse.up()

def tool(pg, name, sec=None):
    return pg.locator(f'#tools .tool[data-name^="{name}"]' + (f'[data-sec="{sec}"]' if sec else "")).first.click()


def check(ok, msg):
    print(("PASS " if ok else "FAIL ") + msg)
    if not ok: fails.append(msg)

async def launch(p, prof):
    ctx = await p.chromium.launch_persistent_context(prof, executable_path=CHROME, headless=False, timezone_id="Australia/Brisbane", accept_downloads=True,
        args=[f"--disable-extensions-except={EXT}", f"--load-extension={EXT}", "--headless=new", "--no-sandbox"])
    sw = ctx.service_workers[0] if ctx.service_workers else await ctx.wait_for_event("serviceworker")
    return ctx, sw.url.split("/")[2]

async def main():
    prof = tempfile.mkdtemp(prefix="iamtk")
    async with async_playwright() as p:
        ctx, eid = await launch(p, prof)
        pg = await ctx.new_page(); await pg.set_viewport_size({"width": 900, "height": 1500})
        errs = []; pg.on("pageerror", lambda e: errs.append(str(e))); pg.on("console", lambda m: m.type == "error" and errs.append(m.text))
        url = f"chrome-extension://{eid}/panel.html"
        await pg.goto(url); await pg.wait_for_timeout(500)
        # 1. tour: every tab and sub-tab, both themes
        views = 0
        for theme in ("dark", "light"):
            await pg.evaluate(f"document.documentElement.dataset.theme='{theme}'")
            for i in range(await pg.locator("#tools .tool").count()):
                await pg.locator("#tools .tool").nth(i).click(); await pg.wait_for_timeout(120); views += 1
                if SHOTS and theme == "dark":
                    os.makedirs(SHOTS, exist_ok=True); await pg.screenshot(path=f"{SHOTS}/{i}.png")
        check(views >= 14 and not errs, f"tour of {views} views without errors {errs[:2]}")
        # 2. example chips
        await tool(pg, "SID")
        await pg.locator(".chips button", has_text="Domain Admins").click(); await pg.wait_for_timeout(150)
        check("Domain Admins" in await pg.locator("main").inner_text() or "512" in await pg.locator("main").inner_text(), "SID example decodes")
        await tool(pg, "JWT"); await pg.locator(".chips button", has_text="Expired").click(); await pg.wait_for_timeout(150)
        check("Expired" in await pg.locator("main").inner_text(), "JWT expired example shows banner")
        # 3. time zone
        await tool(pg, "Time converter")
        z = pg.locator(".tzpick input").first
        check(await z.input_value() == "Australia/Brisbane", "zone defaults to the computer's zone")
        await z.fill("Europe/London"); await z.dispatch_event("change"); await pg.wait_for_timeout(200)
        check("Europe/London" in await pg.locator("main").inner_text() and "UTC+00:00" in await pg.locator("main").inner_text(), "zone change updates results")
        # 4. draft autosave: build a Saviynt rule, reload, expect it restored
        # consistency: every button row has uniform control heights, and a Copy is always on the right
        bad = []
        for tl in await pg.locator("#tools .tool").all():
            await tl.click(); await pg.wait_for_timeout(100)
            hs = set(await pg.evaluate("[...document.querySelectorAll('#acts button')].map(b=>Math.round(b.getBoundingClientRect().height))"))
            cp = await pg.evaluate("(()=>{const b=[...document.querySelectorAll('#acts button')];const c=b.findIndex(x=>x.textContent.trim().startsWith('Copy'));return c<0||c>=b.length-1||b.slice(c+1).every(x=>x.textContent.includes('Download')||x.textContent.includes('Save'))})()")
            if len(hs) > 1 or not cp: bad.append(await tl.get_attribute("data-name"))
        check(not bad, "Button rows: same control height, Copy on the right" + (" — check: " + ", ".join(bad) if bad else ""))
        await pg.keyboard.press("Control+k"); await pg.wait_for_timeout(150)
        await pg.keyboard.type("jwt"); await pg.keyboard.press("Enter"); await pg.wait_for_timeout(250)
        check(await pg.locator("#tTitle").inner_text() == "JWT" and not await pg.locator("#jump").evaluate("d => d.open"), "Ctrl+K finds a tool and opens it")
        bare = []
        for tl in await pg.locator("#tools .tool").all():
            await tl.click(); await pg.wait_for_timeout(120)
            if not await pg.locator("#acts").is_visible(): bare.append(await tl.get_attribute("data-name"))
        check(not bare, "Every tool has a button row" + (" — missing: " + ", ".join(bare) if bare else ""))
        await tool(pg, "Saviynt rule builder", "Saviynt"); await pg.wait_for_timeout(200)
        if await pg.locator("main input[list]").count() == 0: await pg.locator("button", has_text="Add condition").first.click()
        await pg.locator("main input[list]").first.fill("customproperty14"); await pg.locator("main input[list]").first.dispatch_event("input")
        await pg.locator("main input[list]").first.dispatch_event("change")
        await pg.wait_for_timeout(900)
        before = await pg.locator("main pre").first.inner_text()
        await pg.goto(url); await pg.wait_for_timeout(900)
        await pg.wait_for_timeout(300)
        after = await pg.locator("main pre").first.inner_text()
        check("add a condition" not in after.lower() and after.strip() != "", f"draft restored after reload ({before[:30]!r} -> {after[:30]!r})")

        # 5. reordering: buttons keep focus, Alt+arrows, drag and drop, Graph batch dependsOn, CSV columns
        await tool(pg, "Saviynt rule builder", "Saviynt"); await pg.wait_for_timeout(200)
        for _ in range(3):
            await pg.locator("button", has_text="Add condition").first.click()
        attrs = ["username", "firstname", "lastname"]
        n = await pg.locator("main .row").count()
        for i in range(n): await pg.locator("main .row input.mono").nth(i).fill(attrs[i % 3] if i < 3 else "x"); await pg.locator("main .row input.mono").nth(i).dispatch_event("input")
        names = lambda: pg.eval_on_selector_all("main .row input.mono", "els => els.map(e => e.value || e.placeholder)")
        base = await names(); first = base[0]
        await pg.locator('main .row [data-act="down"]').first.click(); await pg.wait_for_timeout(100)
        foc = await pg.evaluate("document.activeElement && document.activeElement.dataset.act")
        after = await names()
        check(after[1] == first and foc in ("down", "up"), f"down button moves row and keeps focus ({foc})")
        await pg.keyboard.press("Enter"); await pg.wait_for_timeout(100)
        check((await names())[2] == first, "pressing Enter again moves it another place")
        await pg.locator("main .row input.mono").nth(2).focus(); await pg.keyboard.press("Alt+ArrowUp"); await pg.wait_for_timeout(100)
        check((await names())[1] == first, "Alt+Up moves the row")
        before = await names()
        await pg.locator("main .row .dh").nth(0).drag_to(pg.locator("main .row").nth(2), target_position={"x": 40, "y": 28}); await pg.wait_for_timeout(150)
        check((await names()) != before and sorted(await names()) == sorted(before), f"drag and drop reorders {before} -> {await names()}")
        # groups: import a real-style rule, then move rows in and out of the group
        rule = "( Users.username is updated OR Users.firstname is updated OR Users.lastname is updated OR Users.email is updated ) AND ( Users.employeeType =Student ) AND"
        await pg.locator("button", has_text="Import existing rule").first.click(); await pg.locator("main textarea").first.fill(rule)
        await pg.locator("button", has_text="Parse into builder").first.click(); await pg.wait_for_timeout(250)
        out = lambda: pg.locator("main pre").first.inner_text()
        o0 = await out()
        check(o0.startswith("((") and o0.index("))") < o0.lower().index("employeetype"), f"imported rule is grouped: {o0[:60]}")
        # drag the last member of the group (email) to below the Student row: it must leave the group, and Student must stay outside it
        await drag_to_row(pg, pg.locator("main .row .dh").nth(3), pg.locator("main .row").nth(4)); await pg.wait_for_timeout(200)
        o1 = await out(); nm = await names()
        check(nm[-1] == "email" and nm[3] == "employeeType" and o1.lower().index("employeetype") > o1.index("))") and not o1.rstrip().endswith("))") and o1.rstrip().endswith("AND (##a.email isupdated##)"),
              f"dragging a member out of the group to the bottom leaves it outside ({nm}) {o1[:30]}...{o1[-30:]}")
        # whole-group moves: collapse the group, drag it below the Student group
        await pg.locator(".grp-h .tgl").first.click(); await pg.wait_for_timeout(150)
        check(await pg.locator(".grp.collapsed").count() == 1 and "condition" in await pg.locator(".grp-sum").first.inner_text(), "group collapses to a summary line")
        await drag_to_row(pg, pg.locator(".grp.collapsed > .grp-h .dh"), pg.locator("main .row").nth(0)); await pg.wait_for_timeout(200)
        o3 = await out(); check(o3.startswith("(a.employeeType") or o3.lower().startswith("(a.employeetype"), f"collapsed group dragged below the next row moves as one block: {o3[:40]}...")
        check("))" in o3 and o3.count("isupdated") >= 4, "its conditions came with it")
        # undo restores, redo re-applies
        await pg.locator('button[aria-label="Undo"]').first.click(); await pg.wait_for_timeout(150)
        check((await out()).startswith("((##a."), "Undo puts the group back")
        await pg.locator('button[aria-label="Redo"]').first.click(); await pg.wait_for_timeout(150)
        check((await out()).lower().startswith("(a.employeetype"), "Redo re-applies it")
        await pg.locator('button[aria-label="Undo"]').first.click(); await pg.wait_for_timeout(150)
        # expand again; drop the row at the bottom (email, left there by the earlier check) onto the first group's bottom strip
        await pg.locator(".grp-h .tgl").first.click(); await pg.wait_for_timeout(150)
        await drag_manual(pg, pg.locator("main .row .dh").nth(4), "main .grp-drop.end"); await pg.wait_for_timeout(200)
        o4 = await out(); check(o4.startswith("((") and o4.index("email") < o4.index("))") and o4.lower().index("employeetype") > o4.index("))"), f"drop on a group's bottom strip adds the row as its last member: {o4[-80:]}")
        # drop on a group's header = first member
        await drag_to_row(pg, pg.locator("main .row .dh").last, pg.locator("main .grp-h").first, 0.5); await pg.wait_for_timeout(200)
        o4b = await out(); check(o4b.startswith("((a.employeeType") and o4b.index("username") > o4b.index("employeeType"), f"drop on a group's header makes the row its first member: {o4b[:50]}")
        await pg.locator('button[aria-label="Undo"]').first.click(); await pg.wait_for_timeout(150)
        # arrow stepping: step it back out (one press) and check it is no longer in the group
        await pg.locator('main .row [data-act="down"]').nth(await pg.locator("main .row").count() - 2).click(); await pg.wait_for_timeout(150)
        o5 = await out(); check(o5 != o4, "arrow steps it across the group boundary")
        # Fix brackets
        await pg.locator("button", has_text="Import existing rule").first.click(); await pg.locator("main textarea").first.fill("( Users.username is updated OR Users.email is updated")
        await pg.locator("button", has_text="Parse into builder").first.click(); await pg.wait_for_timeout(200)
        check(await pg.locator("button", has_text="Fix brackets").count() == 1, "unbalanced rule offers Fix brackets")
        await pg.locator("button", has_text="Fix brackets").first.click(); await pg.wait_for_timeout(200)
        o6 = await out(); check(await pg.locator("button", has_text="Fix brackets").count() == 0 and o6.count("(") == o6.count(")"), f"Fix brackets balances the rule: {o6[:50]}")
        # Undo on the Graph filters
        await tool(pg, "Graph query"); await pg.wait_for_timeout(200)
        n0 = await pg.locator("main .row").count(); await pg.locator("button", has_text="Add condition").first.click(); await pg.wait_for_timeout(100)
        n1 = await pg.locator("main .row").count(); await pg.locator('button[aria-label="Undo"]').first.click(); await pg.wait_for_timeout(100)
        check(n1 == n0 + 1 and await pg.locator("main .row").count() == n0, f"Undo removes an added Graph filter ({n0}->{n1}->{await pg.locator('main .row').count()})")
        # Clear all on the rule builder
        await tool(pg, "Saviynt rule builder", "Saviynt"); await pg.wait_for_timeout(150)
        for _ in range(2): await pg.locator("button", has_text="Add condition").first.click()
        nr = await pg.locator("main .row").count()
        await pg.locator("button", has_text="Clear all").first.click(); await pg.wait_for_timeout(100)
        n_clr = await pg.locator("main .row").count()
        await pg.locator('button[aria-label="Undo"]').first.click(); await pg.wait_for_timeout(100)
        check(nr >= 2 and n_clr == 0 and await pg.locator("main .row").count() == nr, f"Clear all empties the rule builder and Undo restores it ({nr}->{n_clr})")
        # clear (x) button on suggestion boxes
        await tool(pg, "Saviynt rule builder", "Saviynt"); await pg.wait_for_timeout(150)
        await pg.locator("button", has_text="Add condition").first.click()
        ci = pg.locator("main .row input.mono").last; await ci.fill("username"); await ci.press("Tab"); await ci.hover()
        check(await pg.locator("main .clr .x").last.is_visible(), "clear button shows on hover when the box has a value")
        await pg.locator("main .clr .x").last.click(); await pg.wait_for_timeout(100)
        check(await ci.input_value() == "" and (await pg.locator("main pre").first.inner_text()).rstrip().endswith("(##a. isupdated##)"), "clear button empties the box and that row of the rule")
        # Graph query: Show as switch
        await tool(pg, "Graph query"); await pg.wait_for_timeout(150)
        await pg.locator("main .segmented button", has_text="Encoded").click(); await pg.wait_for_timeout(120)
        check(await pg.locator("main .segmented button.on").inner_text() == "Encoded" and "Encoded:" in await pg.locator("main .muted").last.inner_text(), "Graph query: Show as switch selects Encoded and the note follows")
        await pg.locator("main .segmented button", has_text="Readable").click(); await pg.wait_for_timeout(120)
        check(await pg.locator("main .segmented button.on").inner_text() == "Readable", "Graph query: switch back to Readable")
        # CSV import from a file
        await tool(pg, "User import CSV", "Saviynt"); await pg.wait_for_timeout(150)
        open("/tmp/smoke_users.csv", "w").write("USERNAME,ENDDATE\r\nalice,01/09/2026\r\n")
        open("/tmp/smoke_more.csv", "w").write("username,email\r\nbob,bob@x.com\r\n")
        cvals = lambda: pg.locator("main table.csvt input").evaluate_all("els => els.map(e => e.value)")
        await pg.locator("#acts button", has_text="Import CSV").first.click()
        await pg.locator("main input[type=file]").set_input_files("/tmp/smoke_users.csv"); await pg.wait_for_timeout(250)
        check("alice" in await cvals() and "2026-01-09" in await cvals(), "CSV import: a chosen file imports straight into an empty table (headers and date fixed)")
        check(await pg.locator("main .impnote").count() == 1, "CSV import: a note reports what was loaded")
        await pg.locator("button", has_text="Read dates as dd/mm/yyyy instead").click(); await pg.wait_for_timeout(150)
        check("2026-09-01" in await cvals(), "CSV import: ambiguous dates can be read as dd/mm/yyyy")
        await pg.locator("button", has_text="Undo import").click(); await pg.wait_for_timeout(150)
        check("alice" not in await cvals(), "CSV import: Undo import restores the previous table")
        for f in ("/tmp/smoke_users.csv", "/tmp/smoke_more.csv"):
            if await pg.locator("main input[type=file]").count() == 0: await pg.locator("#acts button", has_text="Import CSV").first.click()
            await pg.locator("main input[type=file]").set_input_files(f); await pg.wait_for_timeout(250)
        check("bob" in await pg.locator("main textarea").first.input_value(), "CSV import: with rows already present the file waits in the box for Replace / Add")
        await pg.locator("button", has_text="Add rows").click(); await pg.wait_for_timeout(200)
        check("alice" in await cvals() and "bob" in await cvals() and "email" in await pg.locator("main .chip .nm").all_inner_texts(), "CSV import: Add rows keeps the existing rows and adds columns")
        await pg.locator("button", has_text="Undo import").click(); await pg.wait_for_timeout(150)
        await pg.locator("button", has_text="Close import").first.click() if await pg.locator("button", has_text="Close import").count() else None
        dt = await pg.evaluate_handle("() => { const d = new DataTransfer(); d.items.add(new File(['username,enddate\\nzed,2027-01-15\\n'], 'z.csv', {type: 'text/csv'})); return d; }")
        await pg.dispatch_event("main .dropwrap .panel >> nth=1", "dragenter", {"dataTransfer": dt}); await pg.wait_for_timeout(80)
        check(await pg.locator(".dropzone").is_visible(), "CSV import: dragging a file over the page shows the drop area")
        await pg.dispatch_event("main .dropwrap .panel >> nth=1", "drop", {"dataTransfer": dt}); await pg.wait_for_timeout(250)
        check(not await pg.locator(".dropzone").is_visible() and await pg.locator("main textarea").count() == 1, "CSV import: dropping onto a table with rows opens the import box with the file")
        async with pg.expect_download() as dl: await pg.locator("button", has_text="Download .csv").click()
        check((await dl.value).suggested_filename == "smoke_users-updated.csv", "CSV import: the download is named after the imported file")
        # CSV: clear all columns (with Undo) and named column sets
        await tool(pg, "User import CSV", "Saviynt"); await pg.wait_for_timeout(150)
        ccols = lambda: pg.locator("main .chip .nm").all_inner_texts()
        await pg.locator("button", has_text="Clear columns").click(); await pg.wait_for_timeout(150)
        check(await ccols() == [], "CSV: Clear columns removes every column")
        await pg.locator("#acts .stundo").click(); await pg.wait_for_timeout(150)
        check(len(await ccols()) > 0, "CSV: Undo after Clear columns brings them back")
        await pg.locator("button", has_text="Save column set").click(); await pg.wait_for_timeout(100)
        await pg.keyboard.type("Smoke Starter"); await pg.keyboard.press("Enter"); await pg.wait_for_timeout(250)
        check(any("Smoke Starter" in o for o in await pg.locator('main select[aria-label="Load a saved column set"] option').all_inner_texts()), "CSV: a saved column set keeps the name you gave it")
        await pg.locator("button", has_text="Save column set").click(); await pg.wait_for_timeout(100)
        await pg.keyboard.type("Second Set"); await pg.keyboard.press("Enter"); await pg.wait_for_timeout(250)
        if not await pg.locator("#rail").is_visible(): await pg.locator("#railBtn").click(); await pg.wait_for_timeout(150)
        check(await pg.locator("#rail").is_visible() and "My column sets (2)" in await pg.locator("#rtTitle").inner_text(), "Rail: saved column sets show in the rail with a count")
        await pg.locator(".saved .grip").nth(1).drag_to(pg.locator(".saved").first, target_position={"x": 50, "y": 3}); await pg.wait_for_timeout(300)
        nm = await pg.locator(".saved .sname").all_inner_texts()
        check(nm[0] == "Second Set", f"Saved list: drag the grip to reorder ({nm})")
        await pg.locator("#rtClose").click(); await pg.wait_for_timeout(100)
        check(not await pg.locator("#rail").is_visible(), "Rail: the close button hides it")
        await pg.locator("button", has_text="Edit quick adds").click(); await pg.wait_for_timeout(100)
        await pg.locator("button", has_text="+ New group").click(); await pg.wait_for_timeout(100)
        await pg.keyboard.type("SmokeGrp"); await pg.locator(".qadd").last.fill("zzz"); await pg.keyboard.press("Enter")
        check("isn't a Saviynt attribute" in await pg.locator(".qhint").last.inner_text(), "CSV: quick-add groups reject free-typed columns")
        await pg.locator(".qadd").last.fill("employeeclass"); await pg.keyboard.press("Enter"); await pg.wait_for_timeout(150)
        check(await pg.locator("main .quick button", has_text="+ SmokeGrp").count() == 1, "CSV: a new quick-add group gets its own + button")
        await pg.locator(".qrow").first.locator('.chip button[title="Remove column"]').first.focus(); await pg.keyboard.press("Alt+ArrowRight"); await pg.wait_for_timeout(150)
        check((await pg.locator(".qrow").first.locator(".chip .nm").all_inner_texts())[:2] == ["firstname", "username"], "CSV: quick-add columns can be moved")
        await pg.locator("button", has_text="Done").click()
        check(await pg.locator("button", has_text="Close editor").count() == 0 and await pg.locator("button", has_text="Edit quick adds").count() == 1, "CSV: Done closes the quick-add editor")
        await pg.locator("button", has_text="Edit quick adds").click(); await pg.wait_for_timeout(100)
        check(await pg.locator("button", has_text="Edit quick adds").count() == 0 and await pg.locator(".qstate").count() == 1, "CSV: Edit quick adds button swaps to a label while the editor is open")
        await pg.keyboard.press("Escape"); await pg.wait_for_timeout(100)
        check(await pg.locator(".qpanel").count() == 0, "CSV: Escape closes the quick-add editor")
        await pg.locator("#railBtn").click(); await pg.wait_for_timeout(100)
        check(await pg.locator("#rail .saved:not(.snip) button", has_text="Load").count() == 2, "Saved column sets: Load in the rail")
        if not await pg.locator("#rbody details.rex").evaluate("e=>e.open"): await pg.locator("#rbody details.rex summary").click(); await pg.wait_for_timeout(100)
        await pg.locator("#rbody .snip button", has_text="Load").nth(1).click(); await pg.wait_for_timeout(150)
        check(await ccols() == ["username", "enddate"], "Rail snippets: loading a column-set snippet fills the columns")
        await pg.locator("#rtClose").click(); await pg.wait_for_timeout(100)
        # Entra group members CSV generator
        await tool(pg, "Entra group members CSV"); await pg.wait_for_timeout(150)
        await pg.locator("textarea[aria-label=Members]").fill("a@example.edu.au\nb@example.edu.au\nb@example.edu.au\nnot-valid"); await pg.wait_for_timeout(150)
        gt = await pg.locator("main").inner_text()
        check("2 valid" in gt and "1 duplicate removed" in gt and "not-valid" in gt, "Group CSV: counts valid, removes duplicates, flags invalid")
        out = await pg.locator("main textarea[readonly]").input_value()
        check(out.replace("\r", "") == "Member object ID or user principal name [memberObjectIdOrUpn] Required\na@example.edu.au\nb@example.edu.au", "Group CSV: output matches Entra's template layout")
        await pg.locator("button", has_text="Clear").last.click(); await pg.wait_for_timeout(100)
        check(await pg.locator("textarea[aria-label=Members]").input_value() == "", "Group CSV: Clear empties the list")
        await pg.locator("#acts .stundo").click(); await pg.wait_for_timeout(100)
        check("a@example.edu.au" in await pg.locator("textarea[aria-label=Members]").input_value(), "Group CSV: Undo brings the list back")
        await pg.evaluate("""()=>{const dt=new DataTransfer(); dt.items.add(new File(['d@example.edu.au'],'dropped.csv',{type:'text/csv'})); window.__dt=dt; document.dispatchEvent(new DragEvent('dragenter',{dataTransfer:dt,bubbles:true,cancelable:true}))}""")
        check(await pg.locator(".dropzone:visible").count() >= 1, "Group CSV: dragging a file shows the drop strip")
        await pg.evaluate("document.dispatchEvent(new DragEvent('drop',{dataTransfer:window.__dt,bubbles:true,cancelable:true}))"); await pg.wait_for_timeout(250)
        check("d@example.edu.au" in await pg.locator("textarea[aria-label=Members]").input_value(), "Group CSV: dropping a file adds its members")
        # app shell: sidebar, title, hash routes, collapse, last tool
        await tool(pg, "Time converter"); await pg.wait_for_timeout(150)
        check(await pg.locator("#tTitle").inner_text() == "Time converter" and "time zones" in await pg.locator("#tDesc").inner_text(), "Shell: title and descriptor follow the selected tool")
        check(pg.url.endswith("#time-time-converter"), f"Shell: each tool has its own address ({pg.url.split('#')[-1]})")
        await pg.goto(url); await pg.wait_for_timeout(500)
        check(await pg.locator("#tTitle").inner_text() == "Time converter", "Shell: reopens on the last tool used")
        await pg.goto(url + "#decoders-jwt"); await pg.wait_for_timeout(400)
        check(await pg.locator("#tTitle").inner_text() == "JWT", "Shell: a link opens that tool")
        await pg.goto(url + "#saviynt-csv"); await pg.reload(); await pg.wait_for_timeout(400)
        check(await pg.locator("#tTitle").inner_text() == "User import CSV", "Shell: an old link to the renamed CSV tool still opens it")
        await pg.goto(url + "#decoders-jwt"); await pg.reload(); await pg.wait_for_timeout(300)
        check(not await pg.locator("#railBtn").is_visible(), "Rail: no button on a tool without saved items (JWT)")
        await pg.set_viewport_size({"width": 1200, "height": 1500}); await pg.wait_for_timeout(200)
        await pg.locator('#tools .sec[data-sec="Time"]').click(); await pg.wait_for_timeout(100)
        check(not await pg.locator('#tools .tool[data-name="Cron"]').is_visible() and await pg.locator('#tools .sec[data-sec="Time"] .scount').inner_text() == "2", "Sidebar: clicking a section heading folds it and shows the tool count")
        await pg.locator('#tools .sec[data-sec="Decoders"]').click(); await pg.wait_for_timeout(100)
        check(await pg.locator('#tools .tool[data-name="JWT"]').is_visible() and await pg.locator('#tools .sec[data-sec="Decoders"]').get_attribute("aria-expanded") == "true", "Sidebar: the section holding the open tool can't be folded")
        await pg.keyboard.press("Control+k"); await pg.keyboard.type("Cron"); await pg.keyboard.press("Enter"); await pg.wait_for_timeout(200)
        check(await pg.locator('#tools .tool[data-name="Cron"]').is_visible(), "Sidebar: opening a tool in a folded section unfolds it")
        # Upgrade safety: storage written by an older version (old tool id, pre-section layout) still opens a tool
        errs_up = []; pg.on("pageerror", lambda e: errs_up.append(str(e)))
        for legacy in ({"lastTool": "saviynt-csv"}, {"lastTabName": "Rule builders", "sub:rules": "Entra"}, {"lastTool": "tools-password"}):
            await pg.evaluate("chrome.storage.local.clear()"); await pg.evaluate(f"chrome.storage.local.set({legacy!r})".replace("True", "true"))
            await pg.goto(url.split("#")[0]); await pg.wait_for_timeout(500)
            check(await pg.locator("#titlebar").inner_text() != "" and not errs_up, f"Upgrade: legacy storage {list(legacy)[0]} opens a tool ({(await pg.locator('#titlebar').inner_text())[:24]!r})")
        await tool(pg, "Saviynt rule builder", "Saviynt"); await pg.wait_for_timeout(200)
        await pg.evaluate("chrome.storage.local.remove('railOpen')"); await pg.reload(); await pg.wait_for_timeout(400)
        await pg.set_viewport_size({"width": 1700, "height": 1000}); await pg.wait_for_timeout(250)
        check(await pg.locator("#rail").is_visible() and await pg.evaluate("document.body.classList.contains('rail-docked')"), "Rail: docked and open at a wide window")
        check(await pg.locator("#railBtn").inner_text() == "My rules" and await pg.locator("#rbody details.rex").evaluate("e=>e.open"), "Rail: titled per tool, and Examples start open while nothing is saved")
        await pg.locator("#rbody .snip button", has_text="Load").nth(2).click(); await pg.wait_for_timeout(200)
        check("datelt" in await pg.locator("main pre").first.inner_text() or "adddate" in await pg.locator("main pre").first.inner_text(), "Rail: a Saviynt snippet loads into the builder")
        await pg.locator("#rbody details.rex a", has_text="Settings").click(); await pg.wait_for_timeout(300)
        check(await pg.locator("#settings").is_visible(), "Rail: the Examples note links to Settings")
        await pg.locator("#setExamples").uncheck(); await pg.locator("#settings [data-save]").click(); await pg.wait_for_timeout(300)
        check(await pg.locator("#rbody details.rex").count() == 0, "Settings: turning off examples removes the Examples section")
        await pg.evaluate("chrome.storage.local.set({showExamples: true})"); await pg.wait_for_timeout(300)
        check(await pg.locator("#rbody details.rex").count() == 1, "Settings: turning examples back on restores the section")
        await pg.set_viewport_size({"width": 1200, "height": 1500}); await pg.wait_for_timeout(250)
        check(not await pg.locator("#rail").is_visible(), "Rail: closed by default on a narrower window")
        await pg.locator("#sbToggle").click(); await pg.wait_for_timeout(150)
        check(await pg.evaluate("document.body.classList.contains('sb-collapsed')") and await pg.locator("#side").evaluate("e=>e.getBoundingClientRect().width") < 80, "Shell: sidebar collapses to icons")
        await pg.locator("#sbToggle").click(); await pg.wait_for_timeout(150)
        check(await pg.locator("#side").evaluate("e=>e.getBoundingClientRect().width") > 150, "Shell: sidebar expands again")
        await pg.locator("#cog").click(); await pg.wait_for_timeout(100)
        check(await pg.locator("#menu").is_visible() and await pg.locator("#menu").evaluate("e=>e.getBoundingClientRect().top >= 0"), "Shell: Settings menu opens from the sidebar footer")
        await pg.keyboard.press("Escape"); await pg.set_viewport_size({"width": 900, "height": 1500})
        await tool(pg, "Entra group members CSV"); await pg.wait_for_timeout(150)
        await pg.locator("textarea[aria-label=Members]").fill("a@example.edu.au\nb@example.edu.au\nnope"); await pg.wait_for_timeout(150)
        await pg.locator("button", has_text="Remove invalid").click(); await pg.wait_for_timeout(150)
        check(await pg.locator("textarea[aria-label=Members]").input_value() == "a@example.edu.au\nb@example.edu.au", "Group CSV: Remove invalid drops the bad entries")
        check(await pg.locator("#acts").is_visible() and await pg.locator("#acts button", has_text="Download").count() == 1, "Group CSV: actions sit in the workspace button row")
        await tool(pg, "Saviynt rule builder", "Saviynt")
        check(await pg.locator("#acts").is_visible() and await pg.locator("#acts button", has_text="Copy").count() == 1 and await pg.locator("#acts button[aria-label=Undo]").count() == 1, "Rule builder: import, undo, save and copy sit in the button row")
        await tool(pg, "User import CSV", "Saviynt"); await pg.wait_for_timeout(300)
        check(await pg.locator("#acts button", has_text="Download").count() == 1 and await pg.locator("#acts button", has_text="Clear rows").count() == 1 and await pg.locator("#main select[aria-label='Load a saved column set']").count() == 1, "Saviynt CSV: actions in the button row, saved sets in Columns")
        # mixed AND/OR warning follows connector changes immediately
        await tool(pg, "Saviynt rule builder", "Saviynt"); await pg.wait_for_timeout(150)
        await pg.locator("button", has_text="Import existing rule").first.click(); await pg.locator("main textarea").first.fill("( Users.a is updated OR Users.b is updated AND Users.c is updated OR Users.d is updated ) AND Users.employeeType =Student")
        await pg.locator("button", has_text="Parse into builder").first.click(); await pg.wait_for_timeout(250)
        check(await pg.locator(".mixmsg").count() == 1 and await pg.locator("select.mixbad").count() == 1, "mixed AND/OR: warning on the group and the odd connector outlined")
        await pg.locator(".grp select.joiner").nth(1).select_option("OR"); await pg.wait_for_timeout(150)
        check(await pg.locator(".mixmsg").count() == 0 and await pg.locator("select.mixbad").count() == 0, "changing the odd connector clears the warning without collapsing the group")
        await pg.locator(".grp select.joiner").nth(1).select_option("AND"); await pg.wait_for_timeout(150)
        check(await pg.locator(".mixmsg").count() == 1, "changing it back shows the warning again")
        # Graph batch: dependsOn follows its request
        await tool(pg, "Graph batch"); await pg.wait_for_timeout(200)
        while await pg.locator("main .row").count() < 3: await pg.locator("button", has_text="Add request").first.click()
        for i, u in enumerate(["/users/a", "/users/b", "/users/c"]): await pg.locator("main .row input.mono").nth(i).fill(u); await pg.locator("main .row input.mono").nth(i).dispatch_event("input")
        await pg.locator("main .row select").nth(3).select_option("1")     # request 2 depends on #1
        await pg.locator('main .row [data-act="down"]').first.click(); await pg.wait_for_timeout(150)   # move request 1 below request 2
        out = await pg.locator("main pre").first.inner_text()
        import json as _j
        reqs = _j.loads(out)["requests"]; b = next(r for r in reqs if r["url"] == "/users/b"); a = next(r for r in reqs if r["url"] == "/users/a")
        await pg.locator("button", has_text="Add request").first.click(); await pg.wait_for_timeout(100)
        c4 = await pg.locator("main .row").count(); await pg.locator('button[aria-label="Undo"]').first.click(); await pg.wait_for_timeout(100)
        check(await pg.locator("main .row").count() == c4 - 1, "Undo removes an added batch request")
        check(b.get("dependsOn") == [a["id"]], f"batch dependsOn follows request after a move ({b.get('dependsOn')} vs a.id={a['id']})")
        # Graph batch: import, blank requests, examples, URL suggestions
        await pg.locator("#acts button", has_text="Import existing batch").click(); await pg.wait_for_timeout(100)
        await pg.locator("main textarea").first.fill('{"requests":[{"id":"1","method":"GET","url":"/users/x"},{"id":"2","method":"GET","url":"/users/x/manager","dependsOn":["1"]}]}')
        await pg.locator("main .panel button", has_text="Import").click(); await pg.wait_for_timeout(150)
        check(await pg.locator("main .row").count() == 2 and "/users/x/manager" in await pg.locator("main pre").first.inner_text(), "Batch: Import existing batch loads the requests")
        await pg.locator("button", has_text="Add request").first.click(); await pg.wait_for_timeout(100)
        check(len(_j.loads(await pg.locator("main pre").first.inner_text())["requests"]) == 2 and await pg.locator("main .row").count() == 3, "Batch: a blank request is left out of the output")
        check(await pg.locator("datalist#graph-batch-urls option").count() > 10, "Batch: the URL box has suggestions")
        if not await pg.locator("#rail").is_visible(): await pg.locator("#railBtn").click(); await pg.wait_for_timeout(150)
        if not await pg.locator("#rbody details.rex").evaluate("e=>e.open"): await pg.locator("#rbody details.rex summary").click()
        await pg.locator("#rbody .snip button", has_text="Load").first.click(); await pg.wait_for_timeout(200)
        check(await pg.locator("main .row").count() == 3 and "/users/{id}/manager" in await pg.locator("main pre").first.inner_text(), "Batch: an example loads into the builder")
        await pg.locator("#rtClose").click(); await pg.wait_for_timeout(100)
        await pg.locator("#acts button", has_text="Repeat for a list").click(); await pg.wait_for_timeout(100)
        await pg.locator("main .panel input.mono").first.fill("/users/{id}/memberOf")
        await pg.locator("main .panel textarea").last.fill("\n".join(f"user{i}@example.edu.au" for i in range(25)) + "\nUSER0@example.edu.au")
        await pg.wait_for_timeout(200)
        check(await pg.locator("main .panel .label", has_text="Batch 2 of 2").count() == 1 and "1 duplicate removed" in await pg.locator("main .panel .hint", has_text="duplicate").first.inner_text(), "Batch helper: 25 IDs split into two batches, duplicates dropped")
        await pg.locator("main .panel textarea").last.fill("a@x.au\nb@x.au\nc#EXT#@x.au")
        await pg.locator("main .panel button", has_text="Replace requests").click(); await pg.wait_for_timeout(200)
        out = _j.loads(await pg.locator("main pre").first.inner_text())["requests"]
        check([r["url"] for r in out] == ["/users/a@x.au/memberOf", "/users/b@x.au/memberOf", "/users/c%23EXT%23@x.au/memberOf"], "Batch helper: Replace requests fills one request per ID, encoded")
        if await pg.locator("#rtClose").is_visible(): await pg.locator("#rtClose").click(); await pg.wait_for_timeout(100)
        # CSV columns
        await tool(pg, "User import CSV", "Saviynt"); await pg.wait_for_timeout(200)
        cols = lambda: pg.eval_on_selector_all("main .chip .nm", "els => els.map(e => e.textContent)")
        c0 = await cols()
        await pg.locator('main .chip [data-act="left"]').first.focus(); await pg.keyboard.press("Alt+ArrowRight"); await pg.wait_for_timeout(100)
        check((await cols())[:2] == c0[:2][::-1], "CSV column moves right (Alt+→)")
        check(await pg.evaluate("document.activeElement.title") == "Remove column", "CSV: focus stays on the chip after an Alt+arrow move")
        await pg.locator("main .chip .dh").nth(1).drag_to(pg.locator("main .chip").nth(0), target_position={"x": 2, "y": 8}); await pg.wait_for_timeout(150)
        check((await cols())[:2] == c0[:2], f"CSV column drag restores order {await cols()}")
        check(not errs, f"no console errors overall {errs[:2]}")
        await ctx.close()
    shutil.rmtree(prof, ignore_errors=True)
    sys.exit(1 if fails else 0)
asyncio.run(main())
