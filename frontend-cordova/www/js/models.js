// Clase Padre Base
class RegistroOmegAgenda {
    constructor(id, titulo, fecha) {
        this.id = id;
        this.titulo = titulo;
        this.fecha = fecha;
    }
}

// Clase Hija 1: Eventos del Calendario
class EventoCalendario extends RegistroOmegAgenda {
    constructor(id, titulo, fecha, hora, prioridad, descripcion) {
        super(id, titulo, fecha);
        this.hora = hora;
        this.prioridad = prioridad;
        this.descripcion = descripcion;
    }
}

// Clase Hija 2: Rutinas de Entrenamiento
class RutinaEntrenamiento extends RegistroOmegAgenda {
    constructor(id, ejercicio, detalle, dia_semana, completada) {
        super(id, ejercicio, dia_semana);
        this.detalle = detalle;
        this.completada = Number(completada) === 1;
    }
}

// Clase Hija 3: Entradas del Diario Personal
class EntradaDiario extends RegistroOmegAgenda {
    constructor(id, titulo, contenido, fecha, foto_base64) {
        super(id, titulo, fecha);
        this.contenido = contenido;
        this.foto_base64 = foto_base64;
    }
}