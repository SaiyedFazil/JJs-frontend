# Menu & categories API: changes for the mobile app

**For:** the JJ's Kitchen backend (`JJs-Backend`)
**From:** the mobile app team, 2026-11-26
**Checked against:** backend branch `stage` at `03b28a9`, and the live server (`GET /api/user/category/get-all-categories`) on 2026-11-26

## Why

The app's Menu tab is moving from sample data to these two endpoints. When a customer opens Menu, the app will:

1. call `GET /user/category/get-all-categories` and `GET /user/products` at the same time;
2. show every category in the order the categories call returns it, with that category's dishes under it (matched on `category.id`);
3. run search, the Pure Veg filter and the price sort on the phone, over the full list;
4. load each dish photo only when its row scrolls into view (lazy loading).

So the menu needs **the whole menu in one response, in the restaurant's order, with no pagination**. A restaurant menu is about 150 dishes, roughly 50 KB of JSON, which one request handles easily.

## Summary

| # | Change | Where | Priority |
|---|---|---|---|
| 1 | Send `id`, a real `image` or `null`, in menu order; leave out empty categories | `GET /user/category/get-all-categories` | Required |
| 2 | Send every active product, no pagination, new row shape, fixed order | `GET /user/products` | Required |
| 3 | Add `sort_order` to categories and products | migration + admin create/update | Required |
| 4 | Remove ratings from every customer response | `/user/products` and all user APIs | Required |
| 5 | Replace placeholder category images; add the missing categories | live data | Required |
| 6 | Ratings: only for delivered orders; admin-only view | `/user/rating`, admin | With the orders work |
| 7 | Bestseller flag and sold-out flag | product model | Next |
| 8 | Bugs found along the way | various | Fix while there |
| 9 | gzip responses | `src/index.ts` | Recommended |

---

## 1. Categories: `GET /user/category/get-all-categories`

Stays public (no login), same URL.

**Today (live):**

```json
{ "success": true, "data": [{ "name": "Chicken Tandoor", "image": "Not here the image" }, …] }
```

- No `id`, so the app cannot match products to their category.
- `image` is placeholder text, not a URL.
- No `ORDER BY`, so the order can change between calls.
- Swagger shows `id` and `categoryType`, but `getAllCategoriesHandler` (`src/services/category/category.service.ts`) selects only `name` and `image`.

**Wanted:**

```json
{
  "success": true,
  "message": "Categories retrieved successfully.",
  "data": [
    {
      "id": 1,
      "name": "Chicken Tandoor",
      "image": "https://res.cloudinary.com/<cloud>/image/upload/v1/categories/chicken-tandoor.jpg"
    },
    { "id": 2, "name": "Mutton Tandoor", "image": null }
  ]
}
```

Rules:

- **Fields:** exactly `id` (integer), `name` (string) and `image` (a full `https://` URL, or `null`). The app does not use `categoryType`, timestamps or `is_deleted`, so leave them out.
- **Which categories:** `is_deleted = false` **and** at least one product that `GET /user/products` would return (active, not deleted). An empty category must not show up as an empty section. An `EXISTS` subquery on `"Product"` does this.
- **Order:** `sort_order ASC, id ASC` (see §3).
- **Image:** send `null` whenever the stored value is not an `http(s)://` URL. Never send placeholder text.
- Update the Swagger example to match this exactly.

---

## 2. Products: `GET /user/products`

Stays behind login (User role), same URL.

**Today:**

- Paginated (`page`, `limit` up to 100, default 10); the response is `{ rows, pagination }`.
- No `ORDER BY`. Page 2 can repeat or skip dishes from page 1.
- Prices arrive as strings (`"250.00"`), because Postgres `DECIMAL` comes back from Sequelize as a string.
- Each row carries `product_rating`.
- Each row carries the category's `name` and `image`, but not its `id`.
- Images come as an array.

**Wanted:**

```json
{
  "success": true,
  "message": "Products retrieved successfully",
  "data": [
    {
      "id": 101,
      "name": "Tandoori Chicken",
      "description": "Whole chicken marinated overnight in yogurt, saffron & red chilli.",
      "selling_price": 499,
      "mrp": 549,
      "is_veg": false,
      "min_order_qty": 1,
      "max_order_qty": 10,
      "image": "https://res.cloudinary.com/<cloud>/image/upload/v1/products/tandoori-chicken.jpg",
      "category": { "id": 1, "name": "Chicken Tandoor" }
    }
  ]
}
```

Rules:

- **No pagination.** Return every product where `is_deleted = false` and `status = 'active'`, and whose category is not deleted. Drop `page` and `limit`. `data` is a plain array, with no `rows` and no `pagination`. The app does not call this endpoint yet, so changing its shape breaks nothing on our side.
- **Order:** category `sort_order`, category `id`, product `sort_order`, product `id`, all ascending. Every call returns the same order.
- **Numbers are numbers:** send `selling_price` and `mrp` as JSON numbers (`499`, `249.5`), not strings. Convert with `Number(...)` before sending.
- **MRP:** the app shows a struck-through MRP and a "% off" label only when `mrp > selling_price`. With no discount, `mrp` equals `selling_price`. Admin create/update should reject `mrp < selling_price`.
- **Image:** one URL string: the product's primary image, otherwise its first remaining image, skipping deleted images (`is_deleted = true`). Send `null` if it has none. Send the original Cloudinary URL as stored; the app asks Cloudinary for a small resized copy itself, so no thumbnail field is needed.
- **Category:** only `id` and `name`. No category image here.
- **Quantity limits:** the app keeps the quantity stepper between `min_order_qty` and `max_order_qty`.
- **No rating of any kind** (see §4).
- **Description:** may be an empty string; the app then shows none.
- **Filters:** `search`, `category`, `min_price` and `max_price` can stay as optional filters (the app sends none of them), but fix search (§8.1).

Sequelize notes:

- Without `limit`, the `images` include (hasMany) no longer forces a subquery.
- Category include: `required: true, where: { is_deleted: false }, attributes: ['id', 'name']`.
- Images include: `required: false, where: { is_deleted: false }, attributes: ['image', 'is_primary']`, then pick the primary one (or the first) in JS.
- Remove the `ratings` include.

---

## 3. Display order: `sort_order`

The restaurant decides the menu order, not the database's row order.

- Migration: add `sort_order INTEGER NOT NULL DEFAULT 0` to `categories` and to `"Product"`.
- Admin create/update for categories and products accept an optional `sort_order` (integer, 0 or more).
- Ties break on `id`, so the order is stable even before anyone sets it.
- Starting category order (the menu the app was designed from):

| sort_order | Category |
|---|---|
| 1 | Chicken Tandoor |
| 2 | Mutton Tandoor |
| 3 | Sea Food |
| 4 | JJ's Tawa Junction |
| 5 | Main Course · Chicken |
| 6 | Main Course · Mutton |
| 7 | Special Sizzlers |
| 8 | Veg Main Course |
| 9 | Non-Veg Chinese |
| 10 | Veg Chinese |
| 11 | Soups |
| 12 | Salad & Papad |
| 13 | Roti / Bread |
| 14 | Beverages |
| 15 | Desserts |

---

## 4. Ratings are admin-only

Customers **never** see a product rating: not on the menu, the dish page, favourites, cart or orders. Ratings are collected after an order is completed, and they exist only so the admin team can see what to improve.

- Remove `product_rating`, and the `ratings` include that computes it, from `GET /user/products` and `GET /user/products/:categoryId`.
- No customer-facing response, now or later, carries a rating, a rating average or a rating count. The app shows no rating at all, the restaurant's included, so no restaurant-level rating is needed either.
- Swagger: remove `average_rating` from `UserAllProductsResponse`.

How ratings are collected is in §6.

---

## 5. Data fixes on the live database

- All 10 live categories have `image = "Not here the image"`. Upload real images (the admin upload already stores Cloudinary URLs), or leave them so the API sends `null`. On create/update, check that `image` is an `https://` URL.
- The live database has 10 categories. The menu the app was designed from also has **Soups, Salad & Papad, Roti / Bread, Beverages and Desserts**. Please confirm these with the restaurant and add them, with their dishes.
- Set `sort_order` as in the table in §3.

---

## 6. Ratings: collection rules (with the orders work)

The menu doesn't need these. They are needed before the app asks customers for ratings. Today `POST /user/rating/create` lets any user rate any product once, with no order behind it.

- A user can rate a product only from **one of their own orders that has been delivered**. Add `order_id` to the ratings table and check three things: the order belongs to the user, it was delivered, and it contains that product.
- One rating per user, per order, per product. Rating the same dish on a later order is a new rating.
- An existing rating returns `409 Conflict` with the usual `{ success, message }` envelope. Today `rating.service.ts` catches its own "already rated" error, and the controller answers `500 { error: "Failed to create rating" }`.
- The create call returns `{ success, message }` only, never an average.
- Add an **admin-only** endpoint to read ratings: per product, the average and the count, plus the individual ratings with order id and date.

---

## 7. Next: what the menu design shows that the API can't yet

The menu works without these. The app hides each feature until its field exists. No dish has Half/Full prices, so no portion fields are needed.

| Feature in the app | Field on the product | Notes |
|---|---|---|
| BESTSELLER tag, Bestseller sort, Home's bestseller rail | `is_bestseller: boolean` | Admin toggle. |
| "Sold out" (row greyed, no Add button) | `is_available: boolean` | Admin toggle for "not available today". Different from `status: 'inactive'`, which hides the dish. Don't work it out from `available_stock`: it defaults to 0, which would make every dish sold out. |

---

## 8. Bugs found along the way

1. **Search matches name AND description.** `products.service.ts` sets `where.name` and `where.description` separately, so Sequelize ANDs them and a search for "tandoori" misses most dishes. Put both conditions inside one `[Op.or]`:

   ```ts
   (where as any)[Op.or] = [
     { name: { [Op.iLike]: `%${search}%` } },
     { description: { [Op.iLike]: `%${search}%` } },
   ];
   ```
2. **No `ORDER BY`** in the products and categories queries (fixed by §3).
3. **Deleted images are returned.** The images include does not filter `is_deleted`.
4. **Products in deleted categories are returned.** The category include is not `required` and not filtered.
5. **Swagger doesn't match the responses.** For categories, `id` and `categoryType` are documented but not sent. For products, `average_rating` is documented but `product_rating` is sent, and prices are documented as numbers but sent as strings. Update both to the shapes in this document.
6. **Duplicate endpoint.** `getAllProductsHandler` and `getProductByCategoryIdHandler` are copies of each other, and `GET /user/products/:categoryId` does what `?category=` already does. Please remove it. That also frees `GET /user/products/:id` for a dish-detail endpoint later.

---

## 9. Recommended: gzip

`src/index.ts` has no compression. Add the `compression` middleware. The full menu (about 50 KB of JSON) then drops to roughly 8–10 KB over mobile data.

---

## Not needed (please don't build)

- Pagination for the menu (`page`, `limit`, `pagination`).
- The category's `image` inside each product.
- Thumbnails or multiple image sizes (the app resizes through Cloudinary URLs).
- Product counts per category (the app counts the list it has).
- Any rating field in a customer response.

---

## How to check it's done

1. `GET /user/category/get-all-categories` with no token: every item has exactly `id`, `name` and `image`; `image` is an `https://` URL or `null`; the order follows `sort_order`; a category whose products are all inactive is absent.
2. `GET /user/products` with a User token: `data` is an array holding every active product (compare the count with the database); there is no `pagination`; two calls return the same order.
3. `selling_price` and `mrp` are numbers in the JSON, not strings.
4. Neither response contains any key with `rating` in its name.
5. Every product's `category.id` appears in the categories response.
6. A product whose only image is deleted has `image: null`. An inactive product, a deleted product and a product in a deleted category are all absent.
7. `GET /user/products?search=tandoori` returns dishes with "tandoori" in either the name or the description.
8. Swagger at `/api-docs` shows exactly these shapes.
