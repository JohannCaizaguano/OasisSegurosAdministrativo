/**
 * Texto de la política de tratamiento de datos v1.0 (HU-33, D5), transcrito de
 * `docs/proteccion-datos/politica-tratamiento-datos-v1.0.md`.
 *
 * ponytail: una sola versión, copiada a mano. Techo: cada versión nueva es otra transcripción.
 * Salida: importar el Markdown con `?raw` y un renderizador cuando haya más de una.
 *
 * Se omiten las notas internas y los enlaces a documentos del repositorio (insumos, registro de
 * actividades, encargados, plan de respuesta): no son páginas del portal. Los datos «a completar
 * por Oasis» se conservan entre corchetes.
 */
export function PoliticaV1() {
  return (
    <div className="grid gap-5 text-cuerpo">
      <p className="text-caption text-muted-foreground">
        Versión 1.0 · vigente desde [a completar por Oasis]
      </p>

      <section className="grid gap-2">
        <h2 className="text-title font-bold">1. Responsable</h2>
        <p>
          Oasis Seguros, bróker de seguros con domicilio en Quito, Ecuador (RUC, dirección y
          delegado de protección de datos: a completar por Oasis), es el responsable del tratamiento
          de los datos personales registrados en su Sistema de Registro de Pagos de Primas (SRPP).
          Esta política se rige por la Ley Orgánica de Protección de Datos Personales (LOPDP,
          Registro Oficial Suplemento 459, 26/05/2021) y su Reglamento.
        </p>
      </section>

      <section className="grid gap-2">
        <h2 className="text-title font-bold">2. Finalidades</h2>
        <p>Tratamos sus datos para:</p>
        <ul className="grid list-disc gap-1.5 pl-5">
          <li>identificarle como cliente y administrar sus pólizas y su plan de cuotas;</li>
          <li>registrar y validar sus pagos y emitir sus recibos digitales;</li>
          <li>
            permitirle verificar la autenticidad de sus recibos, mediante una huella que se registra
            en la red Polygon sin ningún dato suyo;
          </li>
          <li>darle acceso al portal con su cuenta y proteger esa cuenta;</li>
          <li>enviarle avisos sobre su cuenta y sus pagos;</li>
          <li>mantener la seguridad del sistema y una bitácora de las acciones realizadas;</li>
          <li>atender sus solicitudes sobre sus datos.</li>
        </ul>
        <p>No usamos sus datos para publicidad ni los vendemos.</p>
      </section>

      <section className="grid gap-2">
        <h2 className="text-title font-bold">3. Datos que tratamos</h2>
        <ul className="grid list-disc gap-1.5 pl-5">
          <li>
            <strong>Identificación y contacto:</strong> tipo y número de identificación (cédula, RUC
            o pasaporte), nombres y apellidos o razón social, correo y teléfono.
          </li>
          <li>
            <strong>Seguros y pagos:</strong> pólizas, cuotas, pagos, comprobantes y recibos.
          </li>
          <li>
            <strong>Cuenta:</strong> correo, nombre, rol, contraseña (guardada solo como huella
            irreversible) y la versión y fecha en que aceptó esta política.
          </li>
          <li>
            <strong>Seguridad:</strong> dirección IP, fecha y acción en la bitácora y en los
            registros técnicos.
          </li>
        </ul>
        <p>No pedimos datos sensibles.</p>
      </section>

      <section className="grid gap-2">
        <h2 className="text-title font-bold">4. Base legal</h2>
        <p>
          Tratamos sus datos para ejecutar el contrato de intermediación de seguros que mantiene con
          Oasis, para cumplir obligaciones legales, por nuestro interés legítimo en la seguridad y
          en la integridad verificable de los recibos y, en lo que corresponda, con su
          consentimiento al aceptar esta política.
        </p>
      </section>

      <section className="grid gap-2">
        <h2 className="text-title font-bold">5. Sus derechos y cómo ejercerlos</h2>
        <p>Usted puede pedir:</p>
        <ul className="grid list-disc gap-1.5 pl-5">
          <li>
            <strong>Acceso:</strong> conocer qué datos suyos tratamos;
          </li>
          <li>
            <strong>Rectificación:</strong> corregir datos inexactos o incompletos;
          </li>
          <li>
            <strong>Eliminación:</strong> suprimir sus datos cuando ya no sean necesarios o retire
            su consentimiento;
          </li>
          <li>
            <strong>Oposición:</strong> oponerse a un tratamiento concreto;
          </li>
          <li>
            <strong>Portabilidad:</strong> recibir sus datos en un formato estructurado.
          </li>
        </ul>
        <p>
          Escríbanos a [correo de contacto de protección de datos] indicando su nombre, su
          identificación y el derecho que ejerce. Registramos su solicitud y la respondemos dentro
          de 10 días. Si pide la eliminación, sus datos personales se anonimizan; los registros de
          pagos y recibos se conservan sin vincularse a usted, y la huella en la red Polygon deja de
          poder relacionarse con su persona. Si no está conforme con la respuesta, puede acudir a la
          Superintendencia de Protección de Datos Personales.
        </p>
      </section>

      <section className="grid gap-2">
        <h2 className="text-title font-bold">6. Conservación</h2>
        <p>
          Conservamos sus datos mientras sea cliente de Oasis y durante el plazo que exige la ley
          para los registros de seguros y pagos (a validar por Oasis). La bitácora de seguridad se
          conserva al menos un año y los respaldos, 30 días.
        </p>
      </section>

      <section className="grid gap-2">
        <h2 className="text-title font-bold">7. Encargados</h2>
        <p>
          Para operar el sistema contratamos proveedores que tratan datos por nuestra cuenta y bajo
          nuestras instrucciones: el servidor (OVHcloud), el envío de correo (Brevo), el acceso a la
          red Polygon (un proveedor RPC, que no recibe datos personales) y el almacenamiento cifrado
          de respaldos (Backblaze B2).
        </p>
      </section>

      <section className="grid gap-2">
        <h2 className="text-title font-bold">8. Transferencias</h2>
        <p>
          No transferimos sus datos a otros países, salvo a los encargados de la sección 7 cuando
          sus servidores estén fuera del Ecuador y solo para prestar su servicio. La ubicación de
          cada uno y las garantías de esa transferencia: a validar por Oasis.
        </p>
      </section>

      <section className="grid gap-2">
        <h2 className="text-title font-bold">9. Seguridad</h2>
        <p>
          Usted accede solo con su cuenta, y cada usuario ve únicamente lo que le corresponde. Las
          conexiones van cifradas, las contraseñas se guardan como huella irreversible, las sesiones
          se cierran tras 30 minutos de inactividad, toda modificación queda en una bitácora que no
          se puede alterar y los respaldos externos van cifrados. En la red Polygon solo se
          registran valores que no revelan nada sobre usted. Si ocurre una vulneración que le
          afecte, se lo comunicaremos.
        </p>
      </section>

      <section className="grid gap-2">
        <h2 className="text-title font-bold">10. Contacto</h2>
        <p>
          Protección de datos de Oasis Seguros: [correo] · [teléfono] · [dirección], a completar por
          Oasis.
        </p>
      </section>

      <section className="grid gap-2">
        <h2 className="text-title font-bold">11. Cambios</h2>
        <p>
          Cada cambio de esta política genera una versión nueva, y el portal le pedirá aceptarla
          otra vez.
        </p>
      </section>
    </div>
  );
}
