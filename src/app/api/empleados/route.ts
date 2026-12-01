import { NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import { prisma } from "@/lib/prisma";
import { formatEmployee, DBEmployee } from "@/lib/db";
import { validatePassword, validateFullName, validatePhone } from "@/lib/validation";

export async function GET() {
  try {
    const rawEmployees = await prisma.employee.findMany({
      orderBy: { creadoEn: "asc" },
    });
    const employees = rawEmployees.map(formatEmployee);
    return NextResponse.json({ success: true, employees });
  } catch (error) {
    console.error("Error in GET /api/empleados:", error);
    return NextResponse.json({ error: "Error al obtener empleados" }, { status: 500 });
  }
}

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const { nombre, telefono, cargo, especialidad, avatarUrl, serviciosIds, activo, username, password } = body;

    // 1. Validar nombre completo
    const nameCheck = validateFullName(String(nombre || ""));
    if (!nameCheck.isValid || !nameCheck.formatted) {
      return NextResponse.json(
        { error: nameCheck.error || "El nombre y apellido del especialista son obligatorios." },
        { status: 400 }
      );
    }
    const cleanNombre = nameCheck.formatted;

    // 2. Validar cargo
    const cleanCargo = typeof cargo === "string" ? cargo.trim() : "";
    if (cleanCargo.length < 2) {
      return NextResponse.json(
        { error: "El cargo del empleado es obligatorio (mínimo 2 caracteres)." },
        { status: 400 }
      );
    }

    // 3. Validar teléfono (si se proporciona)
    let cleanTelefono = "";
    if (telefono && String(telefono).trim() !== "") {
      const phoneCheck = validatePhone(String(telefono));
      if (!phoneCheck.isValid) {
        return NextResponse.json({ error: phoneCheck.error }, { status: 400 });
      }
      cleanTelefono = phoneCheck.formatted || String(telefono).trim();
    }

    // 4. Validar nombre de usuario
    const rawUsername = typeof username === "string" ? username.trim().toLowerCase() : "";
    if (!rawUsername || !/^[a-z0-9._-]{3,30}$/.test(rawUsername)) {
      return NextResponse.json(
        {
          error:
            "El nombre de usuario debe tener entre 3 y 30 caracteres (solo letras minúsculas, números, puntos o guiones, sin espacios).",
        },
        { status: 400 }
      );
    }

    if (!password) {
      return NextResponse.json({ error: "La contraseña es requerida para el acceso del empleado." }, { status: 400 });
    }

    // 5. Validación de contraseña: mínimo 8 caracteres, minúscula, mayúscula, número y símbolo
    const passCheck = validatePassword(password);
    if (!passCheck.isValid) {
      return NextResponse.json(
        {
          error:
            passCheck.error ||
            "La contraseña debe tener al menos 8 caracteres e incluir una letra minúscula, una mayúscula, un número y un símbolo especial (ej. Xiorizos28$).",
        },
        { status: 400 }
      );
    }

    // 6. Validar duplicado de especialista por nombre
    const existingEmployee = await prisma.employee.findFirst({
      where: { nombre: { equals: cleanNombre, mode: "insensitive" } },
    });
    if (existingEmployee) {
      return NextResponse.json(
        { error: `Ya existe un especialista registrado con el nombre "${existingEmployee.nombre}".` },
        { status: 409 }
      );
    }

    // 7. Validar teléfono duplicado en empleados (si se proporcionó)
    if (cleanTelefono) {
      const existingPhone = await prisma.employee.findFirst({
        where: { telefono: cleanTelefono },
      });
      if (existingPhone) {
        return NextResponse.json(
          { error: `El teléfono "${cleanTelefono}" ya pertenece al especialista ${existingPhone.nombre}.` },
          { status: 409 }
        );
      }
    }

    // 8. Validar nombre de usuario o correo duplicado en usuarios
    const existingUser = await prisma.user.findFirst({
      where: {
        OR: [
          { username: { equals: rawUsername, mode: "insensitive" } },
          { email: { equals: `${rawUsername}@xiorizos.com`, mode: "insensitive" } },
        ],
      },
    });

    if (existingUser) {
      return NextResponse.json(
        { error: `El nombre de usuario "${rawUsername}" ya existe en el sistema. Elige otro.` },
        { status: 409 }
      );
    }

    const empId = `emp-${Date.now()}`;
    const newEmployee = await prisma.employee.create({
      data: {
        id: empId,
        nombre: cleanNombre,
        telefono: cleanTelefono,
        cargo: cleanCargo,
        especialidad: (especialidad || "").trim(),
        avatarUrl: avatarUrl || "/images/fundadora_xioilin_guzman.webp",
        serviciosIds: Array.isArray(serviciosIds) ? serviciosIds : ["s1", "s2"],
        activo: activo !== false,
      },
    });

    const hashedPassword = bcrypt.hashSync(password.trim(), 10);
    const newUser = await prisma.user.create({
      data: {
        id: `u-${empId}`,
        username: rawUsername,
        nombre: cleanNombre,
        email: `${rawUsername}@xiorizos.com`,
        password: hashedPassword,
        rol: "empleado",
        telefono: cleanTelefono || null,
      },
    });

    return NextResponse.json({
      success: true,
      employee: formatEmployee(newEmployee),
      user: {
        id: newUser.id,
        username: newUser.username,
        nombre: newUser.nombre,
        email: newUser.email,
        rol: newUser.rol,
      },
    });
  } catch (error) {
    console.error("Error in POST /api/empleados:", error);
    return NextResponse.json({ error: "Error interno al crear el empleado." }, { status: 500 });
  }
}

export async function PUT(req: Request) {
  try {
    const body = await req.json();
    const {
      id,
      nombre,
      telefono,
      cargo,
      especialidad,
      avatarUrl,
      serviciosIds,
      activo,
      tipoInoperatividad,
      fechaInicioInoperatividad,
      fechaFinInoperatividad,
      fechasAusente,
      motivoInoperativo,
    } = body;

    if (!id) {
      return NextResponse.json({ error: "ID de empleado requerido." }, { status: 400 });
    }

    const currentEmployee = await prisma.employee.findUnique({ where: { id } });
    if (!currentEmployee) {
      return NextResponse.json({ error: "El empleado no existe en la base de datos." }, { status: 404 });
    }

    const dataToUpdate: any = {};

    if (nombre !== undefined) {
      const nameCheck = validateFullName(String(nombre));
      if (!nameCheck.isValid || !nameCheck.formatted) {
        return NextResponse.json(
          { error: nameCheck.error || "Nombre y apellido inválidos." },
          { status: 400 }
        );
      }
      const duplicado = await prisma.employee.findFirst({
        where: {
          id: { not: id },
          nombre: { equals: nameCheck.formatted, mode: "insensitive" },
        },
      });
      if (duplicado) {
        return NextResponse.json(
          { error: `Ya existe otro especialista llamado "${duplicado.nombre}".` },
          { status: 409 }
        );
      }
      dataToUpdate.nombre = nameCheck.formatted;
    }

    if (telefono !== undefined) {
      const rawTel = String(telefono).trim();
      if (rawTel !== "") {
        const phoneCheck = validatePhone(rawTel);
        if (!phoneCheck.isValid) {
          return NextResponse.json({ error: phoneCheck.error }, { status: 400 });
        }
        const formattedTel = phoneCheck.formatted || rawTel;
        const dupTel = await prisma.employee.findFirst({
          where: { id: { not: id }, telefono: formattedTel },
        });
        if (dupTel) {
          return NextResponse.json(
            { error: `El teléfono "${formattedTel}" ya está asignado a ${dupTel.nombre}.` },
            { status: 409 }
          );
        }
        dataToUpdate.telefono = formattedTel;
      } else {
        dataToUpdate.telefono = "";
      }
    }

    if (cargo !== undefined) {
      const cleanCargo = String(cargo).trim();
      if (cleanCargo.length < 2) {
        return NextResponse.json({ error: "El cargo debe tener al menos 2 caracteres." }, { status: 400 });
      }
      dataToUpdate.cargo = cleanCargo;
    }

    if (especialidad !== undefined) dataToUpdate.especialidad = String(especialidad).trim();
    if (avatarUrl !== undefined) dataToUpdate.avatarUrl = avatarUrl;
    if (serviciosIds !== undefined) dataToUpdate.serviciosIds = serviciosIds;
    if (activo !== undefined) dataToUpdate.activo = Boolean(activo);

    // Validación de disponibilidad / reposo
    if (tipoInoperatividad === "reposo") {
      if (!fechaInicioInoperatividad || !fechaFinInoperatividad) {
        return NextResponse.json(
          { error: "Para poner en reposo o vacaciones debes especificar la fecha de inicio y fin." },
          { status: 400 }
        );
      }
      if (fechaFinInoperatividad < fechaInicioInoperatividad) {
        return NextResponse.json(
          { error: "La fecha de fin del reposo no puede ser anterior a la fecha de inicio." },
          { status: 400 }
        );
      }
      if (!motivoInoperativo || !String(motivoInoperativo).trim()) {
        return NextResponse.json(
          { error: "Debes indicar el motivo del reposo o permiso." },
          { status: 400 }
        );
      }
    } else if (tipoInoperatividad === "fechas_especificas") {
      if (!Array.isArray(fechasAusente) || fechasAusente.length === 0) {
        return NextResponse.json(
          { error: "Debes seleccionar al menos una fecha específica de inasistencia." },
          { status: 400 }
        );
      }
    }

    if (tipoInoperatividad !== undefined) dataToUpdate.tipoInoperatividad = tipoInoperatividad;
    if (fechaInicioInoperatividad !== undefined) dataToUpdate.fechaInicioInoperatividad = fechaInicioInoperatividad;
    if (fechaFinInoperatividad !== undefined) dataToUpdate.fechaFinInoperatividad = fechaFinInoperatividad;
    if (fechasAusente !== undefined) dataToUpdate.fechasAusente = fechasAusente;
    if (motivoInoperativo !== undefined) dataToUpdate.motivoInoperativo = String(motivoInoperativo).trim();

    const updated = await prisma.employee.update({
      where: { id },
      data: dataToUpdate,
    });

    return NextResponse.json({ success: true, employee: formatEmployee(updated) });
  } catch (error) {
    console.error("Error in PUT /api/empleados:", error);
    return NextResponse.json({ error: "Error interno al actualizar el empleado." }, { status: 500 });
  }
}

export async function DELETE(req: Request) {
  try {
    const { searchParams } = new URL(req.url);
    const id = searchParams.get("id");

    if (!id) {
      return NextResponse.json({ error: "ID de empleado requerido." }, { status: 400 });
    }

    const existing = await prisma.employee.findUnique({ where: { id } });
    if (!existing) {
      return NextResponse.json({ error: "El empleado no existe o ya fue eliminado." }, { status: 404 });
    }

    // Eliminar cuenta de acceso vinculada si existe
    await prisma.user.deleteMany({
      where: { id: `u-${id}` },
    });

    await prisma.employee.delete({
      where: { id },
    });

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("Error in DELETE /api/empleados:", error);
    return NextResponse.json({ error: "Error al eliminar el empleado." }, { status: 500 });
  }
}
