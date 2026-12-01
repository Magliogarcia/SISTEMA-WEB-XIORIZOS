import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { formatProduct, DBProduct } from "@/lib/db";

// GET /api/productos - Listar productos
export async function GET() {
  try {
    const rawProducts = await prisma.product.findMany({
      orderBy: { id: "asc" },
    });
    const productos = rawProducts.map(formatProduct);
    return NextResponse.json({ success: true, productos });
  } catch (error) {
    console.error("Error in GET /api/productos:", error);
    return NextResponse.json({ error: "Error al obtener productos" }, { status: 500 });
  }
}

// POST /api/productos - Crear nuevo producto
export async function POST(req: Request) {
  try {
    const body = await req.json();
    const { nombre, descripcion, precio, costo, imagenUrl, categoria, marca, stock } = body;

    const cleanNombre = typeof nombre === "string" ? nombre.trim() : "";
    if (cleanNombre.length < 3 || cleanNombre.length > 120) {
      return NextResponse.json(
        { error: "El nombre del producto es obligatorio y debe tener entre 3 y 120 caracteres." },
        { status: 400 }
      );
    }

    const cleanMarca = typeof marca === "string" ? marca.trim() : "";
    if (cleanMarca.length < 2) {
      return NextResponse.json(
        { error: "La marca del producto es obligatoria (mínimo 2 caracteres)." },
        { status: 400 }
      );
    }

    const cleanCategoria = typeof categoria === "string" ? categoria.trim() : "";
    if (cleanCategoria.length < 2) {
      return NextResponse.json(
        { error: "La categoría del producto es obligatoria." },
        { status: 400 }
      );
    }

    const numPrecio = Number(precio);
    if (precio === undefined || precio === null || precio === "" || !Number.isFinite(numPrecio) || numPrecio <= 0) {
      return NextResponse.json(
        { error: "El precio de venta debe ser un monto válido mayor a $0." },
        { status: 400 }
      );
    }

    const numCosto =
      costo !== undefined && costo !== null && costo !== ""
        ? Number(costo)
        : Math.round(numPrecio * 0.55 * 100) / 100;
    if (!Number.isFinite(numCosto) || numCosto < 0) {
      return NextResponse.json(
        { error: "El precio de costo debe ser un número válido igual o mayor a $0." },
        { status: 400 }
      );
    }

    const numStock = stock !== undefined && stock !== "" ? Number(stock) : 0;
    if (!Number.isInteger(numStock) || numStock < 0) {
      return NextResponse.json(
        { error: "El stock disponible debe ser un número entero igual o mayor a 0." },
        { status: 400 }
      );
    }

    // Evitar producto duplicado por nombre (insensible a mayúsculas/minúsculas)
    const existente = await prisma.product.findFirst({
      where: { nombre: { equals: cleanNombre, mode: "insensitive" } },
    });
    if (existente) {
      return NextResponse.json(
        { error: `Ya existe un producto registrado con el nombre "${existente.nombre}". Modifica el existente o usa otro nombre.` },
        { status: 409 }
      );
    }

    const prodId = `prod-${Date.now()}`;

    const created = await prisma.product.create({
      data: {
        id: prodId,
        nombre: cleanNombre,
        descripcion: (descripcion || "").trim(),
        precio: Math.round(numPrecio * 100) / 100,
        costo: Math.round(numCosto * 100) / 100,
        imagenUrl: (imagenUrl || "/images/crema_de_peinar_etniker.webp").trim(),
        categoria: cleanCategoria,
        marca: cleanMarca,
        stock: numStock,
        rating: 5.0,
        resenasCount: 1,
      },
    });

    return NextResponse.json({ success: true, producto: formatProduct(created) });
  } catch (error) {
    console.error("Error in POST /api/productos:", error);
    return NextResponse.json({ error: "Error interno al crear el producto." }, { status: 500 });
  }
}

// PUT /api/productos - Modificar producto existente
export async function PUT(req: Request) {
  try {
    const body = await req.json();
    const { id, nombre, descripcion, precio, costo, imagenUrl, categoria, marca, stock } = body;

    if (!id) {
      return NextResponse.json({ error: "ID del producto requerido." }, { status: 400 });
    }

    const current = await prisma.product.findUnique({ where: { id } });
    if (!current) {
      return NextResponse.json({ error: "El producto que intentas actualizar no existe." }, { status: 404 });
    }

    const dataToUpdate: any = {};

    if (nombre !== undefined) {
      const cleanNombre = String(nombre).trim();
      if (cleanNombre.length < 3 || cleanNombre.length > 120) {
        return NextResponse.json(
          { error: "El nombre del producto debe tener entre 3 y 120 caracteres." },
          { status: 400 }
        );
      }
      const duplicado = await prisma.product.findFirst({
        where: {
          id: { not: id },
          nombre: { equals: cleanNombre, mode: "insensitive" },
        },
      });
      if (duplicado) {
        return NextResponse.json(
          { error: `Ya existe otro producto con el nombre "${duplicado.nombre}". Elige un nombre distinto.` },
          { status: 409 }
        );
      }
      dataToUpdate.nombre = cleanNombre;
    }

    if (descripcion !== undefined) dataToUpdate.descripcion = String(descripcion).trim();

    if (precio !== undefined) {
      const numPrecio = Number(precio);
      if (!Number.isFinite(numPrecio) || numPrecio <= 0) {
        return NextResponse.json(
          { error: "El precio de venta debe ser mayor a $0." },
          { status: 400 }
        );
      }
      dataToUpdate.precio = Math.round(numPrecio * 100) / 100;
    }

    if (costo !== undefined && costo !== "") {
      const numCosto = Number(costo);
      if (!Number.isFinite(numCosto) || numCosto < 0) {
        return NextResponse.json(
          { error: "El precio de costo no puede ser negativo." },
          { status: 400 }
        );
      }
      dataToUpdate.costo = Math.round(numCosto * 100) / 100;
    }

    if (imagenUrl !== undefined) dataToUpdate.imagenUrl = String(imagenUrl).trim();

    if (categoria !== undefined) {
      const cleanCat = String(categoria).trim();
      if (cleanCat.length < 2) {
        return NextResponse.json({ error: "La categoría es obligatoria." }, { status: 400 });
      }
      dataToUpdate.categoria = cleanCat;
    }

    if (marca !== undefined) {
      const cleanMarca = String(marca).trim();
      if (cleanMarca.length < 2) {
        return NextResponse.json({ error: "La marca debe tener al menos 2 caracteres." }, { status: 400 });
      }
      dataToUpdate.marca = cleanMarca;
    }

    if (stock !== undefined) {
      const numStock = Number(stock);
      if (!Number.isInteger(numStock) || numStock < 0) {
        return NextResponse.json(
          { error: "El stock debe ser un número entero igual o mayor a 0." },
          { status: 400 }
        );
      }
      dataToUpdate.stock = numStock;
    }

    const updated = await prisma.product.update({
      where: { id },
      data: dataToUpdate,
    });

    return NextResponse.json({ success: true, producto: formatProduct(updated) });
  } catch (error) {
    console.error("Error in PUT /api/productos:", error);
    return NextResponse.json({ error: "Error interno al actualizar el producto." }, { status: 500 });
  }
}

// DELETE /api/productos - Eliminar producto
export async function DELETE(req: Request) {
  try {
    const { searchParams } = new URL(req.url);
    const id = searchParams.get("id");

    if (!id) {
      return NextResponse.json({ error: "ID del producto requerido." }, { status: 400 });
    }

    const existing = await prisma.product.findUnique({ where: { id } });
    if (!existing) {
      return NextResponse.json({ error: "El producto no existe o ya fue eliminado." }, { status: 404 });
    }

    // Verificar integridad referencial con OrderItem antes de eliminar
    const orderItemsCount = await prisma.orderItem.count({
      where: { productId: id },
    });
    if (orderItemsCount > 0) {
      return NextResponse.json(
        {
          error:
            "No se puede eliminar este producto porque está asociado a pedidos históricos. Puedes editarlo y dejar su stock en 0.",
        },
        { status: 409 }
      );
    }

    await prisma.product.delete({
      where: { id },
    });

    return NextResponse.json({ success: true, message: "Producto eliminado correctamente" });
  } catch (error) {
    console.error("Error in DELETE /api/productos:", error);
    return NextResponse.json({ error: "Error al eliminar el producto." }, { status: 500 });
  }
}
