import { NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import { prisma } from "@/lib/prisma";
import { validatePassword, validateFullName, validateEmail, validatePhone } from "@/lib/validation";

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const { nombre, email, password, telefono } = body;

    if (!nombre || !email || !password) {
      return NextResponse.json(
        { error: "Todos los campos obligatorios deben ser completados." },
        { status: 400 }
      );
    }

    const nameCheck = validateFullName(String(nombre));
    if (!nameCheck.isValid || !nameCheck.formatted) {
      return NextResponse.json(
        { error: nameCheck.error || "El nombre y apellido son inválidos." },
        { status: 400 }
      );
    }

    const emailCheck = validateEmail(String(email));
    if (!emailCheck.isValid || !emailCheck.formatted) {
      return NextResponse.json(
        { error: emailCheck.error || "El correo electrónico es inválido." },
        { status: 400 }
      );
    }

    let cleanTelefono: string | null = null;
    if (telefono && String(telefono).trim() !== "") {
      const phoneCheck = validatePhone(String(telefono));
      if (!phoneCheck.isValid) {
        return NextResponse.json(
          { error: phoneCheck.error || "Número de teléfono inválido." },
          { status: 400 }
        );
      }
      cleanTelefono = phoneCheck.formatted || String(telefono).trim();
    }

    // Validación estricta de contraseña (mínimo 8 caracteres, mayúscula, minúscula, número y símbolo)
    const passCheck = validatePassword(password);
    if (!passCheck.isValid) {
      return NextResponse.json(
        { error: passCheck.error || "La contraseña no cumple con los requisitos mínimos de seguridad." },
        { status: 400 }
      );
    }

    const cleanEmail = emailCheck.formatted;
    let baseUsername = cleanEmail.split("@")[0].replace(/[^a-z0-9._-]/g, "");
    if (!baseUsername) baseUsername = `user${Date.now()}`;

    // Comprobar si ya existe un usuario con ese correo
    const existing = await prisma.user.findFirst({
      where: { email: { equals: cleanEmail, mode: "insensitive" } },
    });

    if (existing) {
      return NextResponse.json(
        { error: "Ya existe una cuenta registrada con este correo electrónico." },
        { status: 409 }
      );
    }

    // Evitar colisión de username si dos dominios distintos comparten prefijo (ej. maria@gmail y maria@hotmail)
    const existingUsername = await prisma.user.findFirst({
      where: { username: { equals: baseUsername, mode: "insensitive" } },
    });
    const username = existingUsername ? `${baseUsername}_${Date.now().toString().slice(-4)}` : baseUsername;

    // Hasheo criptográfico unidireccional con bcrypt (salt rounds = 10)
    const hashedPassword = bcrypt.hashSync(password.trim(), 10);
    const userId = `u-${Date.now()}`;

    const newUser = await prisma.user.create({
      data: {
        id: userId,
        username,
        nombre: nameCheck.formatted,
        email: cleanEmail,
        password: hashedPassword,
        rol: "cliente",
        telefono: cleanTelefono,
      },
    });

    return NextResponse.json({
      success: true,
      user: {
        id: newUser.id,
        username: newUser.username,
        nombre: newUser.nombre,
        email: newUser.email,
        rol: newUser.rol,
        telefono: newUser.telefono || undefined,
      },
    });
  } catch (error) {
    console.error("Error in registration route:", error);
    return NextResponse.json(
      { error: "Error en el servidor al procesar el registro." },
      { status: 500 }
    );
  }
}
