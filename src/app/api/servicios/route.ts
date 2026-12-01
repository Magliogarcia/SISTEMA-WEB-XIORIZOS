import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { formatService, DBService } from "@/lib/db";

// GET /api/servicios - Listar servicios
export async function GET(req: Request) {
  try {
    const { searchParams } = new URL(req.url);
    const all = searchParams.get("all") === "true";

    const [rawServices, rawEmployees] = await Promise.all([
      prisma.service.findMany({
        where: all ? undefined : { activo: true },
        orderBy: { id: "asc" },
      }),
      prisma.employee.findMany({
        select: { id: true, nombre: true, cargo: true, avatarUrl: true, serviciosIds: true },
      }),
    ]);

    const servicios = rawServices.map((s) => {
      const formatted = formatService(s);
      const especialistasIds = rawEmployees
        .filter((emp) => emp.serviciosIds && emp.serviciosIds.includes(s.id))
        .map((emp) => emp.id);
      return {
        ...formatted,
        especialistasIds,
      };
    });

    return NextResponse.json({ success: true, servicios });
  } catch (error) {
    console.error("Error in GET /api/servicios:", error);
    return NextResponse.json({ error: "Error al obtener servicios" }, { status: 500 });
  }
}

// POST /api/servicios - Crear nuevo servicio (solo admin)
export async function POST(req: Request) {
  try {
    const body = await req.json();
    const { nombre, descripcion, precio, duracionMin, categoria, imagenUrl, items, activo, especialistasIds } = body;

    const cleanNombre = typeof nombre === "string" ? nombre.trim() : "";
    if (cleanNombre.length < 3) {
      return NextResponse.json(
        { error: "El nombre del servicio es obligatorio y debe tener al menos 3 caracteres." },
        { status: 400 }
      );
    }
    if (cleanNombre.length > 100) {
      return NextResponse.json(
        { error: "El nombre del servicio no puede exceder los 100 caracteres." },
        { status: 400 }
      );
    }

    const cleanDescripcion = typeof descripcion === "string" ? descripcion.trim() : "";
    if (cleanDescripcion.length < 5) {
      return NextResponse.json(
        { error: "La descripción del servicio es obligatoria (mínimo 5 caracteres)." },
        { status: 400 }
      );
    }

    const numPrecio = Number(precio);
    if (precio === undefined || precio === null || precio === "" || !Number.isFinite(numPrecio) || numPrecio <= 0) {
      return NextResponse.json(
        { error: "El precio del servicio debe ser un monto válido mayor a $0." },
        { status: 400 }
      );
    }

    const numDuracion = Number(duracionMin);
    if (!Number.isInteger(numDuracion) || numDuracion < 15 || numDuracion > 480) {
      return NextResponse.json(
        { error: "La duración debe ser un número entero entre 15 y 480 minutos." },
        { status: 400 }
      );
    }

    const cleanCategoria = typeof categoria === "string" ? categoria.trim() : "";
    if (cleanCategoria.length < 2) {
      return NextResponse.json(
        { error: "Debes indicar una categoría válida (mínimo 2 caracteres)." },
        { status: 400 }
      );
    }

    if (!Array.isArray(especialistasIds) || especialistasIds.length === 0) {
      return NextResponse.json(
        { error: "Es obligatorio asignar al menos un especialista a este servicio." },
        { status: 400 }
      );
    }

    // Verificar duplicado de nombre (insensible a mayúsculas/minúsculas)
    const existente = await prisma.service.findFirst({
      where: { nombre: { equals: cleanNombre, mode: "insensitive" } },
    });
    if (existente) {
      return NextResponse.json(
        { error: `Ya existe un servicio registrado con el nombre "${existente.nombre}". Usa un nombre distinto o edita el existente.` },
        { status: 409 }
      );
    }

    // Verificar que los especialistas existan
    const validEmployees = await prisma.employee.findMany({
      where: { id: { in: especialistasIds } },
    });
    if (validEmployees.length === 0) {
      return NextResponse.json(
        { error: "Los especialistas seleccionados no son válidos o no existen en la base de datos." },
        { status: 400 }
      );
    }

    const servId = `serv-${Date.now()}`;

    const created = await prisma.service.create({
      data: {
        id: servId,
        nombre: cleanNombre,
        descripcion: cleanDescripcion,
        duracionMin: numDuracion,
        precio: Math.round(numPrecio * 100) / 100,
        categoria: cleanCategoria,
        imagenUrl: (imagenUrl || "/images/Full_curl.webp").trim(),
        items: Array.isArray(items) ? items.map((i: string) => String(i).trim()).filter(Boolean) : [],
        activo: activo !== false,
      },
    });

    // Asignar el servicio a los especialistas seleccionados
    for (const emp of validEmployees) {
      if (!emp.serviciosIds.includes(servId)) {
        await prisma.employee.update({
          where: { id: emp.id },
          data: { serviciosIds: [...emp.serviciosIds, servId] },
        });
      }
    }

    const resService = {
      ...formatService(created),
      especialistasIds: validEmployees.map((e) => e.id),
    };

    return NextResponse.json({ success: true, servicio: resService });
  } catch (error) {
    console.error("Error in POST /api/servicios:", error);
    return NextResponse.json({ error: "Error interno al crear el servicio." }, { status: 500 });
  }
}

// PUT /api/servicios - Modificar servicio existente (solo admin)
export async function PUT(req: Request) {
  try {
    const body = await req.json();
    const { id, nombre, descripcion, precio, duracionMin, categoria, imagenUrl, items, activo, especialistasIds } = body;

    if (!id) {
      return NextResponse.json({ error: "ID del servicio requerido." }, { status: 400 });
    }

    const currentService = await prisma.service.findUnique({ where: { id } });
    if (!currentService) {
      return NextResponse.json({ error: "El servicio que intentas editar no existe." }, { status: 404 });
    }

    if (especialistasIds !== undefined) {
      if (!Array.isArray(especialistasIds) || especialistasIds.length === 0) {
        return NextResponse.json(
          { error: "Es obligatorio asignar al menos un especialista a este servicio." },
          { status: 400 }
        );
      }
    }

    const dataToUpdate: any = {};

    if (nombre !== undefined) {
      const cleanNombre = String(nombre).trim();
      if (cleanNombre.length < 3 || cleanNombre.length > 100) {
        return NextResponse.json(
          { error: "El nombre del servicio debe tener entre 3 y 100 caracteres." },
          { status: 400 }
        );
      }
      const duplicado = await prisma.service.findFirst({
        where: {
          id: { not: id },
          nombre: { equals: cleanNombre, mode: "insensitive" },
        },
      });
      if (duplicado) {
        return NextResponse.json(
          { error: `Ya existe otro servicio con el nombre "${duplicado.nombre}". Elige un nombre diferente.` },
          { status: 409 }
        );
      }
      dataToUpdate.nombre = cleanNombre;
    }

    if (descripcion !== undefined) {
      const cleanDesc = String(descripcion).trim();
      if (cleanDesc.length < 5) {
        return NextResponse.json(
          { error: "La descripción del servicio debe tener al menos 5 caracteres." },
          { status: 400 }
        );
      }
      dataToUpdate.descripcion = cleanDesc;
    }

    if (precio !== undefined) {
      const numPrecio = Number(precio);
      if (!Number.isFinite(numPrecio) || numPrecio <= 0) {
        return NextResponse.json(
          { error: "El precio del servicio debe ser un número válido mayor a $0." },
          { status: 400 }
        );
      }
      dataToUpdate.precio = Math.round(numPrecio * 100) / 100;
    }

    if (duracionMin !== undefined) {
      const numDur = Number(duracionMin);
      if (!Number.isInteger(numDur) || numDur < 15 || numDur > 480) {
        return NextResponse.json(
          { error: "La duración debe ser un entero entre 15 y 480 minutos." },
          { status: 400 }
        );
      }
      dataToUpdate.duracionMin = numDur;
    }

    if (categoria !== undefined) {
      const cleanCat = String(categoria).trim();
      if (cleanCat.length < 2) {
        return NextResponse.json(
          { error: "La categoría debe tener al menos 2 caracteres." },
          { status: 400 }
        );
      }
      dataToUpdate.categoria = cleanCat;
    }

    if (imagenUrl !== undefined) dataToUpdate.imagenUrl = String(imagenUrl).trim();
    if (items !== undefined && Array.isArray(items)) {
      dataToUpdate.items = items.map((i: string) => String(i).trim()).filter(Boolean);
    }
    if (activo !== undefined) dataToUpdate.activo = Boolean(activo);

    const updated = await prisma.service.update({
      where: { id },
      data: dataToUpdate,
    });

    // Sincronizar especialistas si fueron proporcionados
    if (Array.isArray(especialistasIds)) {
      const allEmployees = await prisma.employee.findMany();
      for (const emp of allEmployees) {
        const shouldHave = especialistasIds.includes(emp.id);
        const currentlyHas = emp.serviciosIds && emp.serviciosIds.includes(id);

        if (shouldHave && !currentlyHas) {
          await prisma.employee.update({
            where: { id: emp.id },
            data: { serviciosIds: [...(emp.serviciosIds || []), id] },
          });
        } else if (!shouldHave && currentlyHas) {
          await prisma.employee.update({
            where: { id: emp.id },
            data: { serviciosIds: emp.serviciosIds.filter((sid) => sid !== id) },
          });
        }
      }
    }

    // Obtener lista final de especialistas
    const finalEmployees = await prisma.employee.findMany({
      where: { serviciosIds: { has: id } },
      select: { id: true },
    });

    const resService = {
      ...formatService(updated),
      especialistasIds: finalEmployees.map((e) => e.id),
    };

    return NextResponse.json({ success: true, servicio: resService });
  } catch (error) {
    console.error("Error in PUT /api/servicios:", error);
    return NextResponse.json({ error: "Error interno al actualizar el servicio." }, { status: 500 });
  }
}

// DELETE /api/servicios - Eliminar servicio (solo admin)
export async function DELETE(req: Request) {
  try {
    const { searchParams } = new URL(req.url);
    const id = searchParams.get("id");

    if (!id) {
      return NextResponse.json({ error: "ID del servicio requerido." }, { status: 400 });
    }

    const existing = await prisma.service.findUnique({ where: { id } });
    if (!existing) {
      return NextResponse.json({ error: "El servicio no existe o ya fue eliminado." }, { status: 404 });
    }

    // Limpiar referencias del servicio en los empleados asignados
    const assignedEmployees = await prisma.employee.findMany({
      where: { serviciosIds: { has: id } },
    });
    for (const emp of assignedEmployees) {
      await prisma.employee.update({
        where: { id: emp.id },
        data: { serviciosIds: emp.serviciosIds.filter((sid) => sid !== id) },
      });
    }

    await prisma.service.delete({
      where: { id },
    });

    return NextResponse.json({ success: true, message: "Servicio eliminado correctamente" });
  } catch (error) {
    console.error("Error in DELETE /api/servicios:", error);
    return NextResponse.json({ error: "Error al eliminar el servicio." }, { status: 500 });
  }
}
