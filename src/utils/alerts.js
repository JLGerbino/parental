
import Swal from "sweetalert2";

const COLOR_PRINCIPAL = "#2c4192";
const COLOR_EXITO = "#CE3F5F";

// Advertencias: datos faltantes, validaciones, etc.
export const mostrarAdvertencia = (mensaje) => {
  return Swal.fire({
    icon: "warning",
    title: "Atención",
    text: mensaje,
    confirmButtonText: "Entendido",
    confirmButtonColor: COLOR_EXITO,
  });
};

// Errores
export const mostrarError = (mensaje) => {
  return Swal.fire({
    icon: "error",
    title: "Ocurrió un error",
    text: mensaje,
    confirmButtonText: "Aceptar",
    confirmButtonColor: COLOR_EXITO,
  });
};

// Confirmación de una operación exitosa
export const mostrarExito = (mensaje) => {
  return Swal.fire({
    icon: "success",
    title: "¡Listo!",
    text: mensaje,
    iconColor: COLOR_EXITO,
    confirmButtonText: "Aceptar",
    confirmButtonColor: COLOR_EXITO,
  });
};

// Ventana de carga con spinner bloqueante
export const mostrarCarga = (mensaje = "Procesando...") => {
  Swal.fire({
    title: mensaje,
    text: "Por favor, esperá un momento.",
    allowOutsideClick: false,
    allowEscapeKey: false,
    showConfirmButton: false,
    didOpen: () => {
      Swal.showLoading();
    },
  });
};

// Cerrar la ventana de carga
export const cerrarCarga = () => {
  Swal.close();
};
