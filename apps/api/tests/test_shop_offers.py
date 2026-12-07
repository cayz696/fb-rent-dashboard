def test_public_hides_inactive_and_anonymous_cannot_write(client, admin):
    created = admin.post("/api/shop/offers", json={
        "title": "FB + FP test",
        "category": "facebook-ads",
        "geo": "Украина",
        "price": 14.5,
        "stock": 3,
        "tags": ["KING", "FP"],
        "active": True,
        "slug": "test-fp",
    })
    assert created.status_code == 201, created.text
    offer_id = created.json()["id"]

    public = client.get("/api/shop/offers")
    assert public.status_code == 200
    assert any(row["slug"] == "test-fp" and row["price"] == 14.5 for row in public.json())

    hidden = admin.patch(f"/api/shop/offers/{offer_id}", json={
        "title": "FB + FP test",
        "category": "facebook-ads",
        "geo": "Украина",
        "price": 14.5,
        "stock": 3,
        "tags": ["KING"],
        "active": False,
        "slug": "test-fp",
    })
    assert hidden.status_code == 200, hidden.text
    assert all(row["slug"] != "test-fp" for row in client.get("/api/shop/offers").json())
    assert any(row["slug"] == "test-fp" for row in admin.get("/api/shop/manage").json())

    denied = client.post("/api/shop/offers", json={
        "title": "nope",
        "category": "facebook-ads",
        "geo": "США",
        "price": 1,
        "stock": 1,
    })
    assert denied.status_code == 401


def test_accounts_are_counted_and_secrets_stay_hidden(admin, client):
    created = admin.post("/api/shop/offers", json={
        "title": "UA farm",
        "category": "facebook-ads",
        "geo": "Украина",
        "price": 10,
        "stock": 99,
    })
    assert created.status_code == 201, created.text
    assert created.json()["stock"] == 0
    offer_id = created.json()["id"]

    loaded = admin.post(f"/api/shop/offers/{offer_id}/accounts", json={
        "text": "\n".join([
            "alpha@example.com:pass-one:alpha@example.com:mail-one:615000000000001:AAAA1111",
            "beta@example.com:pass-two:beta@example.com:mail-two:615000000000002:BBBB2222",
            "broken line",
            "alpha@example.com:pass-one:alpha@example.com:mail-one:615000000000001:AAAA1111",
        ]),
    })
    assert loaded.status_code == 200, loaded.text
    body = loaded.json()
    assert body["added"] == 2
    assert body["duplicates"] == 1
    assert body["stock"] == 2
    assert body["errors"]

    public = client.get("/api/shop/offers").json()
    row = next(item for item in public if item["id"] == offer_id)
    assert row["stock"] == 2
    assert "pass-one" not in str(public)
    assert "AAAA1111" not in str(public)

    listing = admin.get(f"/api/shop/offers/{offer_id}/accounts")
    assert listing.status_code == 200, listing.text
    shown = listing.json()
    assert shown["stock"] == 2
    assert shown["items"][0]["login"].startswith("al") or shown["items"][0]["login"].startswith("be")
    assert "pass-one" not in str(shown)
    assert "AAAA1111" not in str(shown)

    account_id = shown["items"][0]["id"]
    removed = admin.delete(f"/api/shop/offers/{offer_id}/accounts/{account_id}")
    assert removed.status_code == 204
    assert admin.get(f"/api/shop/offers/{offer_id}/accounts").json()["stock"] == 1


def test_duplicate_title_is_rejected_and_order_lands_in_shop(admin):
    first = admin.post("/api/shop/offers", json={
        "title": "🇺🇦 FB + FP (14day+) БЕЗ SIM",
        "category": "facebook-ads",
        "geo": "Украина",
        "price": 14.5,
        "stock": 0,
    })
    assert first.status_code == 201, first.text
    again = admin.post("/api/shop/offers", json={
        "title": "FB + FP (14day+) БЕЗ SIM",
        "category": "facebook-ads",
        "geo": "Украина",
        "price": 10,
        "stock": 0,
    })
    assert again.status_code == 409, again.text

    order = admin.post("/api/shop/orders", json={
        "offer_id": first.json()["id"],
        "qty": 2,
        "buyer": "Олег",
        "contact": "12345",
        "note": "після оплати",
    })
    assert order.status_code == 201, order.text
    assert order.json()["total"] == 29.0
    assert order.json()["status"] == "new"
    assert admin.get("/api/shop/orders/summary").json()["new"] == 1
    listed = admin.get("/api/shop/orders?status=new")
    assert listed.status_code == 200
    assert listed.json()[0]["buyer"] == "Олег"
    moved = admin.patch(f"/api/shop/orders/{order.json()['id']}", json={"status": "work"})
    assert moved.status_code == 200
    assert admin.get("/api/shop/orders/summary").json()["new"] == 0


def test_viewer_cannot_create(viewer):
    res = viewer.post("/api/shop/offers", json={
        "title": "viewer lot",
        "category": "fp",
        "geo": "США",
        "price": 5,
        "stock": 1,
    })
    assert res.status_code == 403
