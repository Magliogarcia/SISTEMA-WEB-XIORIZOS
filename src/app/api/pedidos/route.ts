import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { formatOrder, DBOrder } from "@/lib/db";
import { validatePhone, validateEmail, validateAddress } from "@/lib/validation";

// GET /api/pedidos - Listar pedidos (para admin)
export async function GET() {
  try {
    const rawOrders = await prisma.order.findMany({
      include: { items: true },
      orderBy: { creadoEn: "desc" },
    });
    const pedidos = rawOrders.map(formatOrder);
    return NextResponse.json({ success: true, pedidos });
  } catch (error) {
    console.error("Error in GET /api/pedidos:", error);
    return NextResponse.json({ error: "Error al obtener pedidos" }, { status: 500 });
  }
}

// POST /api/pedidos - Crear nuevo pedido desde checkout
export async function POST(req: Request) {
  try {
    const body = await req.json();
    const { clienteNombre, clienteTelefono, clienteEmail, direccion, items, total, metodoPago, pagoMovil } = body;

    if (!clienteNombre || !clienteTelefono || !clienteEmail || !direccion || !items || !items.length) {
      return NextResponse.json(
        { error: "Faltan datos obligatorios para procesar el pedido." },
        { status: 400 }
      );
    }

    const phoneCheck = validatePhone(String(clienteTelefono));
    if (!phoneCheck.isValid) {
      return NextResponse.json({ error: phoneCheck.error || "Teléfono inválido." }, { status: 400 });
    }

    const emailCheck = validateEmail(String(clienteEmail));
    if (!emailCheck.isValid) {
      return NextResponse.json({ error: emailCheck.error || "Correo inválido." }, { status: 400 });
    }

    const addressCheck = validateAddress(String(direccion));
    if (!addressCheck.isValid) {
      return NextResponse.json({ error: addressCheck.error || "Dirección inválida." }, { status: 400 });
    }

    if (metodoPago === "pagomovil") {
      if (!pagoMovil?.banco || !pagoMovil?.referencia || !pagoMovil?.telefonoEmisor) {
        return NextResponse.json(
          { error: "Para Pago Móvil debes indicar el banco, número de referencia y teléfono emisor." },
          { status: 400 }
        );
      }
      const cleanRef = String(pagoMovil.referencia).trim();
      if (!/^\d{4,16}$/.test(cleanRef)) {
        return NextResponse.json(
          { error: "El número de referencia del Pago Móvil debe contener entre 4 y 16 dígitos numéricos." },
          { status: 400 }
        );
      }
    }

    // Validar existencia y stock suficiente de cada producto antes de descontar
    if (Array.isArray(items)) {
      for (const item of items) {
        const prodId = item.productId || item.product?.id || item.id;
        const cantidadSolicitada = Number(item.cantidad || 1);
        if (prodId) {
          const prod = await prisma.product.findUnique({ where: { id: prodId } });
          if (!prod) {
            return NextResponse.json(
              { error: `El producto "${item.nombre || prodId}" ya no está disponible.` },
              { status: 404 }
            );
          }
          if (prod.stock < cantidadSolicitada) {
            return NextResponse.json(
              { error: `Stock insuficiente para "${prod.nombre}". Solo quedan ${prod.stock} unidades disponibles.` },
              { status: 409 }
            );
          }
        }
      }
      for (const item of items) {
        const prodId = item.productId || item.product?.id || item.id;
        if (prodId) {
          await prisma.product.update({
            where: { id: prodId },
            data: { stock: { decrement: Number(item.cantidad || 1) } },
          });
        }
      }
    }

    const orderId = `ORD-2026-${Math.floor(1000 + Math.random() * 9000)}`;
    const created = await prisma.order.create({
      data: {
        id: orderId,
        clienteNombre: clienteNombre.trim(),
        clienteTelefono: clienteTelefono.trim(),
        clienteEmail: clienteEmail.trim(),
        direccion: direccion.trim(),
        total: Number(total) || 0,
        metodoPago: metodoPago === "pagomovil" ? "pagomovil" : "efectivo",
        pagoMovilBanco: metodoPago === "pagomovil" ? (pagoMovil?.banco || null) : null,
        pagoMovilReferencia: metodoPago === "pagomovil" ? (pagoMovil?.referencia || null) : null,
        pagoMovilTelefonoEmisor: metodoPago === "pagomovil" ? (pagoMovil?.telefonoEmisor || null) : null,
        estado: "pendiente_verificacion",
        notificadoWhatsApp: false,
        items: {
          create: (items || []).map((it: any) => ({
            productId: it.productId || it.product?.id || it.id,
            nombre: it.nombre,
            precio: Number(it.precio || 0),
            cantidad: Number(it.cantidad || 1),
            imagenUrl: it.imagenUrl || null,
          })),
        },
      },
      include: { items: true },
    });

    const nuevoPedido = formatOrder(created);
    return NextResponse.json({ success: true, pedido: nuevoPedido });
  } catch (error) {
    console.error("Error in POST /api/pedidos:", error);
    return NextResponse.json({ error: "Error al crear el pedido." }, { status: 500 });
  }
}

// PATCH /api/pedidos - Actualizar estado del pedido o marcar notificado por WhatsApp
export async function PATCH(req: Request) {
  try {
    const body = await req.json();
    const { id, estado, notificadoWhatsApp, motivoCancelacion } = body;

    if (!id) {
      return NextResponse.json({ error: "ID de pedido requerido." }, { status: 400 });
    }

    const ESTADOS_PERMITIDOS = ["pendiente_verificacion", "verificado", "entregado", "cancelado"];
    if (estado !== undefined && !ESTADOS_PERMITIDOS.includes(estado)) {
      return NextResponse.json(
        { error: `Estado "${estado}" inválido. Valores permitidos: ${ESTADOS_PERMITIDOS.join(", ")}.` },
        { status: 400 }
      );
    }

    const current = await prisma.order.findUnique({
      where: { id },
      include: { items: true },
    });

    if (!current) {
      return NextResponse.json({ error: "Pedido no encontrado" }, { status: 404 });
    }

    // Si se cancela el pedido, restablecer el stock a los productos
    if (estado !== undefined) {
      if (estado === "cancelado" && current.estado !== "cancelado") {
        for (const item of current.items) {
          await prisma.product.update({
            where: { id: item.productId },
            data: { stock: { increment: item.cantidad } },
          }).catch(() => {});
        }
      } else if (current.estado === "cancelado" && estado !== "cancelado") {
        for (const item of current.items) {
          await prisma.product.update({
            where: { id: item.productId },
            data: { stock: { decrement: item.cantidad } },
          }).catch(() => {});
        }
      }
    }

    const dataToUpdate: any = {};
    if (estado !== undefined) dataToUpdate.estado = estado;
    if (motivoCancelacion !== undefined) dataToUpdate.motivoCancelacion = motivoCancelacion;
    if (notificadoWhatsApp !== undefined) dataToUpdate.notificadoWhatsApp = notificadoWhatsApp;

    const updated = await prisma.order.update({
      where: { id },
      data: dataToUpdate,
      include: { items: true },
    });

    return NextResponse.json({ success: true, pedido: formatOrder(updated) });
  } catch (error) {
    console.error("Error in PATCH /api/pedidos:", error);
    return NextResponse.json({ error: "Error al actualizar estado del pedido" }, { status: 500 });
  }
}
